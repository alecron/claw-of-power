import { WebSocketServer, WebSocket } from 'ws'
import { watch } from 'node:fs'
import { createReadStream } from 'node:fs'
import readline from 'node:readline'
import path from 'node:path'
import type { Server } from 'node:http'
import { detectActiveSessions, killSession } from './process-monitor.js'

export function setupWebSocket(server: Server, claudeDir: string) {
  const wss = new WebSocketServer({ server, path: '/ws' })

  const watchers = new Map<string, ReturnType<typeof watch>>()
  const filePositions = new Map<string, number>() // track read position per file

  // Poll for active sessions every 5 seconds
  let pollInterval: NodeJS.Timeout | null = null

  wss.on('connection', (ws) => {
    console.log('[ws] Client connected')

    // Start polling if first client
    if (wss.clients.size === 1) {
      startPolling()
    }

    // Send current active sessions immediately
    sendActiveSessions(ws)

    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(data.toString())
        if (msg.type === 'kill_session' && msg.pid) {
          const success = killSession(msg.pid)
          ws.send(JSON.stringify({ type: 'kill_result', pid: msg.pid, success }))
        }
      } catch { /* ignore bad messages */ }
    })

    ws.on('close', () => {
      console.log('[ws] Client disconnected')
      if (wss.clients.size === 0) {
        stopPolling()
      }
    })
  })

  function broadcast(msg: object) {
    const data = JSON.stringify(msg)
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(data)
      }
    }
  }

  async function sendActiveSessions(ws: WebSocket) {
    const sessions = await detectActiveSessions(claudeDir)
    ws.send(JSON.stringify({ type: 'active_sessions', sessions }))

    // Set up file watchers for active sessions
    for (const session of sessions) {
      if (session.sessionId && session.projectPath) {
        watchSessionFile(session.sessionId, session.projectPath)
      }
    }
  }

  function watchSessionFile(sessionId: string, encodedProject: string) {
    const filePath = path.join(claudeDir, 'projects', encodedProject, `${sessionId}.jsonl`)

    if (watchers.has(filePath)) return

    try {
      const watcher = watch(filePath, async () => {
        // Read new lines from the file
        await streamNewLines(filePath, sessionId)
      })
      watchers.set(filePath, watcher)
    } catch {
      // File might not exist yet
    }
  }

  async function streamNewLines(filePath: string, sessionId: string) {
    const pos = filePositions.get(filePath) ?? 0

    try {
      const stream = createReadStream(filePath, { encoding: 'utf-8', start: pos })
      const rl = readline.createInterface({ input: stream })
      let newPos = pos

      for await (const line of rl) {
        newPos += Buffer.byteLength(line, 'utf-8') + 1 // +1 for newline
        if (!line.trim()) continue

        try {
          const record = JSON.parse(line)
          if (record.type === 'user' || record.type === 'assistant') {
            const content = Array.isArray(record.message?.content)
              ? record.message.content.filter((c: any) => c.type === 'text').map((c: any) => c.text).join('\n')
              : typeof record.message?.content === 'string' ? record.message.content : ''

            const tools = record.type === 'assistant' && Array.isArray(record.message?.content)
              ? record.message.content.filter((c: any) => c.type === 'tool_use').map((c: any) => c.name)
              : []

            const tokens = record.message?.usage ? {
              input: record.message.usage.input_tokens ?? 0,
              output: record.message.usage.output_tokens ?? 0,
            } : undefined

            broadcast({
              type: 'transcript_update',
              sessionId,
              message: {
                role: record.type,
                content: content.slice(0, 2000), // truncate for live view
                timestamp: record.timestamp,
                tools: tools.length > 0 ? tools : undefined,
                tokens,
              },
            })
          }

          // Broadcast metrics update for assistant messages with usage
          if (record.type === 'assistant' && record.message?.usage) {
            broadcast({
              type: 'metrics_update',
              sessionId,
              metrics: {
                model: record.message.model,
                inputTokens: record.message.usage.input_tokens ?? 0,
                outputTokens: record.message.usage.output_tokens ?? 0,
                cacheReadTokens: record.message.usage.cache_read_input_tokens ?? 0,
              },
            })
          }
        } catch { /* skip malformed */ }
      }

      filePositions.set(filePath, newPos)
      rl.close()
    } catch { /* file read error */ }
  }

  let knownPids = new Set<number>()

  function startPolling() {
    pollInterval = setInterval(async () => {
      const sessions = await detectActiveSessions(claudeDir)
      const currentPids = new Set(sessions.map(s => s.pid))

      // Detect new sessions
      for (const session of sessions) {
        if (!knownPids.has(session.pid)) {
          broadcast({ type: 'session_started', ...session })
          if (session.sessionId && session.projectPath) {
            watchSessionFile(session.sessionId, session.projectPath)
          }
        }
      }

      // Detect ended sessions
      for (const pid of knownPids) {
        if (!currentPids.has(pid)) {
          broadcast({ type: 'session_ended', pid })
        }
      }

      knownPids = currentPids
    }, 5000)
  }

  function stopPolling() {
    if (pollInterval) {
      clearInterval(pollInterval)
      pollInterval = null
    }
    for (const [, watcher] of watchers) {
      watcher.close()
    }
    watchers.clear()
    filePositions.clear()
    knownPids.clear()
  }

  return wss
}
