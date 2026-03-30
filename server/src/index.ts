#!/usr/bin/env node
import express from 'express'
import path from 'node:path'
import os from 'node:os'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import open from 'open'
import { loadLiteLLMPricing } from './lib/pricing.js'
import { createStatsRouter } from './api/stats.js'
import { createSessionsRouter } from './api/sessions.js'
import { createSessionRouter } from './api/session.js'
import { createProjectsRouter } from './api/projects.js'
import { createTranscriptRouter } from './api/transcript.js'
import { createCoachRouter } from './api/coach.js'
import { readSessionMetas, preloadSessionData } from './lib/reader.js'
import { setupWebSocket } from './lib/websocket.js'
import fs from 'node:fs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

function parseArgs(): { port: number; noOpen: boolean; claudeDir: string } {
  const args = process.argv.slice(2)
  let port = 3333
  let noOpen = false
  let claudeDir = path.join(os.homedir(), '.claude')

  for (let i = 0; i < args.length; i++) {
    switch (args[i]) {
      case '--port':
        port = parseInt(args[++i], 10)
        break
      case '--no-open':
        noOpen = true
        break
      case '--claude-dir':
        claudeDir = args[++i]
        break
      case '-h':
      case '--help':
        console.log(`
Claw of Power -- Claude Code analytics dashboard

Usage: claw-of-power [options]

Options:
  --port <n>         Port number (default: 3333)
  --no-open          Don't auto-open browser
  --claude-dir <p>   Path to .claude directory (default: ~/.claude)
  -h, --help         Show help
  -v, --version      Show version
`)
        process.exit(0)
        break
      case '-v':
      case '--version':
        console.log('0.1.0')
        process.exit(0)
        break
    }
  }

  return { port, noOpen, claudeDir }
}

async function listenWithRetry(app: express.Express, startPort: number, claudeDir: string): Promise<{ port: number }> {
  for (let port = startPort; port < startPort + 10; port++) {
    try {
      const server = createServer(app)
      const wss = setupWebSocket(server, claudeDir)
      // Mount coach router now that wss is available
      app.use('/api/coach', createCoachRouter(claudeDir, wss))
      await new Promise<void>((resolve, reject) => {
        server.listen(port, () => resolve()).on('error', reject)
      })
      return { port }
    } catch { /* port busy, try next */ }
  }
  throw new Error(`No available port found in range ${startPort}-${startPort + 9}`)
}

async function main() {
  const { port: requestedPort, noOpen, claudeDir } = parseArgs()

  if (!fs.existsSync(claudeDir)) {
    console.error(`Error: Claude Code data not found at ${claudeDir}`)
    console.error('Make sure Claude Code is installed and has been used at least once.')
    process.exit(1)
  }

  // Load LiteLLM pricing in background
  loadLiteLLMPricing()

  // Pre-load JSONL data for accurate cost calculation (model + full token usage)
  const metas = await readSessionMetas(claudeDir)
  await preloadSessionData(claudeDir, metas)

  const app = express()

  // API routes
  app.use('/api/stats', createStatsRouter(claudeDir))
  app.use('/api/sessions', createSessionsRouter(claudeDir))
  app.use('/api/session', createSessionRouter(claudeDir))
  app.use('/api/session', createTranscriptRouter(claudeDir))
  app.use('/api/projects', createProjectsRouter(claudeDir))

  // Static files (production)
  const publicDir = path.join(__dirname, '..', 'public')
  if (fs.existsSync(publicDir)) {
    app.use(express.static(publicDir))
    app.get('/{*splat}', (req, res) => {
      if (req.path.startsWith('/api/')) {
        return res.status(404).json({ error: 'Not found' })
      }
      res.sendFile(path.join(publicDir, 'index.html'))
    })
  }

  const { port } = await listenWithRetry(app, requestedPort, claudeDir)
  const url = `http://localhost:${port}`
  console.log(`Claw of Power running at ${url}`)

  if (!noOpen) {
    open(url)
  }
}

main().catch(err => {
  console.error('Fatal error:', err)
  process.exit(1)
})
