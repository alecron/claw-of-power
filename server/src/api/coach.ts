import { Router } from 'express'
import express from 'express'
import { buildCoachPrompt, spawnCoach, type CoachRequest } from '../lib/coach-service.js'
import type { WebSocketServer } from 'ws'

export function createCoachRouter(claudeDir: string, wss: WebSocketServer): Router {
  const router = Router()
  router.use(express.json())

  // Track active coach process
  let activeCoach: { kill: () => void } | null = null

  router.post('/start', async (req, res) => {
    const request: CoachRequest = req.body

    if (activeCoach) {
      activeCoach.kill()
      activeCoach = null
    }

    try {
      const prompt = await buildCoachPrompt(claudeDir, request)

      // Broadcast to all WS clients
      function broadcast(msg: object) {
        const data = JSON.stringify(msg)
        for (const client of wss.clients) {
          if (client.readyState === 1) { // WebSocket.OPEN
            client.send(data)
          }
        }
      }

      broadcast({ type: 'coach_started', request })

      activeCoach = spawnCoach(
        prompt,
        (chunk) => broadcast({ type: 'coach_chunk', content: chunk }),
        () => {
          broadcast({ type: 'coach_done' })
          activeCoach = null
        },
        (err) => {
          broadcast({ type: 'coach_error', error: err })
          activeCoach = null
        },
      )

      res.json({ status: 'started' })
    } catch (err) {
      res.status(500).json({ error: 'Failed to start coach' })
    }
  })

  router.post('/stop', (_req, res) => {
    if (activeCoach) {
      activeCoach.kill()
      activeCoach = null
      res.json({ status: 'stopped' })
    } else {
      res.json({ status: 'not_running' })
    }
  })

  return router
}
