import { useState, useEffect, useMemo, useRef } from 'react'
import { useWebSocket, type WebSocketMessage } from '@/lib/useWebSocket'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Radio, Skull, ChevronDown, ChevronUp, Wifi, WifiOff, Zap } from 'lucide-react'

interface ActiveSession {
  pid: number
  sessionId: string | null
  projectPath: string | null
  command: string
  startedAt: string
  cwd?: string
}

interface TranscriptMsg {
  role: 'user' | 'assistant'
  content: string
  timestamp: string
  tools?: string[]
  tokens?: { input: number; output: number }
}

interface SessionMetrics {
  model: string | null
  totalInputTokens: number
  totalOutputTokens: number
  totalCacheReadTokens: number
  messageCount: number
}

// Rough cost estimate: $3/MTok input, $15/MTok output (Claude Sonnet-ish pricing)
function estimateCost(metrics: SessionMetrics): number {
  return (metrics.totalInputTokens * 3 + metrics.totalOutputTokens * 15) / 1_000_000
}

function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`
  return String(n)
}

function formatElapsed(startedAt: string): string {
  const elapsed = Date.now() - new Date(startedAt).getTime()
  const seconds = Math.floor(elapsed / 1000)
  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)
  if (hours > 0) return `${hours}h ${minutes % 60}m`
  if (minutes > 0) return `${minutes}m ${seconds % 60}s`
  return `${seconds}s`
}

function decodeProjectPath(encoded: string | null): string {
  if (!encoded) return 'Unknown project'
  // Encoded paths use dashes for / and . — attempt to make readable
  return encoded.replace(/^-/, '/').replace(/-/g, '/')
}

export default function LiveMonitor() {
  const wsUrl = `ws://${window.location.hostname}:${window.location.port || '3333'}/ws`
  const { connected, messages, send } = useWebSocket(wsUrl)

  const [sessions, setSessions] = useState<Map<number, ActiveSession>>(new Map())
  const [transcripts, setTranscripts] = useState<Map<string, TranscriptMsg[]>>(new Map())
  const [metrics, setMetrics] = useState<Map<string, SessionMetrics>>(new Map())
  const [expandedPid, setExpandedPid] = useState<number | null>(null)
  const [killConfirm, setKillConfirm] = useState<number | null>(null)
  const [, setTick] = useState(0) // force re-render for elapsed time

  const transcriptEndRef = useRef<HTMLDivElement>(null)

  // Process incoming WebSocket messages
  useEffect(() => {
    if (messages.length === 0) return

    const latest = messages[messages.length - 1] as WebSocketMessage

    switch (latest.type) {
      case 'active_sessions': {
        const newSessions = new Map<number, ActiveSession>()
        for (const s of latest.sessions as ActiveSession[]) {
          newSessions.set(s.pid, s)
        }
        setSessions(newSessions)
        break
      }
      case 'session_started': {
        const { type: _, ...session } = latest
        setSessions(prev => {
          const next = new Map(prev)
          next.set(session.pid, session as ActiveSession)
          return next
        })
        break
      }
      case 'session_ended': {
        setSessions(prev => {
          const next = new Map(prev)
          next.delete(latest.pid)
          return next
        })
        break
      }
      case 'transcript_update': {
        const { sessionId, message } = latest
        setTranscripts(prev => {
          const next = new Map(prev)
          const existing = next.get(sessionId) ?? []
          next.set(sessionId, [...existing, message as TranscriptMsg])
          return next
        })
        break
      }
      case 'metrics_update': {
        const { sessionId, metrics: m } = latest
        setMetrics(prev => {
          const next = new Map(prev)
          const existing = next.get(sessionId) ?? {
            model: null,
            totalInputTokens: 0,
            totalOutputTokens: 0,
            totalCacheReadTokens: 0,
            messageCount: 0,
          }
          next.set(sessionId, {
            model: m.model ?? existing.model,
            totalInputTokens: existing.totalInputTokens + (m.inputTokens ?? 0),
            totalOutputTokens: existing.totalOutputTokens + (m.outputTokens ?? 0),
            totalCacheReadTokens: existing.totalCacheReadTokens + (m.cacheReadTokens ?? 0),
            messageCount: existing.messageCount + 1,
          })
          return next
        })
        break
      }
      case 'kill_result': {
        // Session will be removed on next poll via session_ended
        break
      }
    }
  }, [messages])

  // Tick every second to update elapsed times
  useEffect(() => {
    const interval = setInterval(() => setTick(t => t + 1), 1000)
    return () => clearInterval(interval)
  }, [])

  // Auto-scroll transcript when expanded
  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [transcripts, expandedPid])

  const sessionList = useMemo(() => Array.from(sessions.values()), [sessions])

  const handleKill = (pid: number) => {
    if (killConfirm === pid) {
      send({ type: 'kill_session', pid })
      setKillConfirm(null)
    } else {
      setKillConfirm(pid)
      // Auto-clear confirmation after 3 seconds
      setTimeout(() => setKillConfirm(prev => prev === pid ? null : prev), 3000)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold">Live Monitor</h1>
          <Badge variant={connected ? 'default' : 'destructive'} className="gap-1">
            {connected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
            {connected ? 'Connected' : 'Disconnected'}
          </Badge>
        </div>
        {sessionList.length > 0 && (
          <span className="text-sm text-muted-foreground">
            {sessionList.length} active session{sessionList.length !== 1 ? 's' : ''}
          </span>
        )}
      </div>

      {sessionList.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Radio className="mb-4 h-12 w-12 text-muted-foreground/30" />
            <p className="text-lg font-medium text-muted-foreground">No active Claude sessions</p>
            <p className="mt-1 text-sm text-muted-foreground/70">
              Sessions will appear here when Claude Code is running
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {sessionList.map(session => {
            const sessionMetrics = session.sessionId ? metrics.get(session.sessionId) : null
            const sessionTranscript = session.sessionId ? transcripts.get(session.sessionId) : null
            const isExpanded = expandedPid === session.pid
            const cost = sessionMetrics ? estimateCost(sessionMetrics) : 0

            return (
              <Card key={session.pid}>
                <CardHeader
                  className="cursor-pointer"
                  onClick={() => setExpandedPid(isExpanded ? null : session.pid)}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="relative">
                        <Zap className="h-5 w-5 text-amber-500" />
                        <span className="absolute -right-0.5 -top-0.5 h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                      </div>
                      <div>
                        <CardTitle className="text-sm font-medium">
                          {decodeProjectPath(session.projectPath)}
                        </CardTitle>
                        <p className="text-xs text-muted-foreground">
                          PID {session.pid} · {formatElapsed(session.startedAt)}
                          {sessionMetrics?.model && ` · ${sessionMetrics.model}`}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      {sessionMetrics && (
                        <div className="flex gap-3 text-xs text-muted-foreground">
                          <span title="Input tokens">In: {formatTokens(sessionMetrics.totalInputTokens)}</span>
                          <span title="Output tokens">Out: {formatTokens(sessionMetrics.totalOutputTokens)}</span>
                          <span title="Estimated cost" className="font-medium text-foreground">
                            ${cost.toFixed(2)}
                          </span>
                        </div>
                      )}
                      <Button
                        variant="destructive"
                        size="xs"
                        onClick={(e) => {
                          e.stopPropagation()
                          handleKill(session.pid)
                        }}
                      >
                        <Skull className="h-3 w-3" />
                        {killConfirm === session.pid ? 'Confirm?' : 'Kill'}
                      </Button>
                      {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </div>
                  </div>
                </CardHeader>

                {isExpanded && (
                  <CardContent>
                    <div className="space-y-2 max-h-[60vh] overflow-y-auto rounded-md border bg-muted/30 p-3">
                      {(!sessionTranscript || sessionTranscript.length === 0) ? (
                        <p className="py-8 text-center text-sm text-muted-foreground">
                          Waiting for transcript data...
                        </p>
                      ) : (
                        sessionTranscript.map((msg, i) => (
                          <div
                            key={i}
                            className={`rounded-md p-2 text-sm ${
                              msg.role === 'user' ? 'bg-muted' : 'bg-primary/5'
                            }`}
                          >
                            <div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">
                              <span className="font-medium">
                                {msg.role === 'user' ? 'You' : 'Claude'}
                              </span>
                              {msg.timestamp && (
                                <span>
                                  {new Date(msg.timestamp).toLocaleTimeString()}
                                </span>
                              )}
                              {msg.tools && msg.tools.length > 0 && (
                                <span className="text-amber-600">
                                  tools: {msg.tools.join(', ')}
                                </span>
                              )}
                              {msg.tokens && (
                                <span className="ml-auto">
                                  {formatTokens(msg.tokens.input)} in / {formatTokens(msg.tokens.output)} out
                                </span>
                              )}
                            </div>
                            <div className="whitespace-pre-wrap break-words font-sans text-xs">
                              {msg.content || '(no text content)'}
                            </div>
                          </div>
                        ))
                      )}
                      <div ref={transcriptEndRef} />
                    </div>
                  </CardContent>
                )}
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
