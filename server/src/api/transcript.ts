import { Router } from 'express'
import { readSessionMetas, readTranscript } from '../lib/reader.js'

export function createTranscriptRouter(claudeDir: string): Router {
  const router = Router()

  router.get('/:id/transcript', async (req, res) => {
    try {
      const metas = await readSessionMetas(claudeDir)
      const session = metas.find(s => s.session_id === req.params.id)

      if (!session) return res.status(404).json({ error: 'Session not found' })

      const messages = await readTranscript(claudeDir, session.session_id, session.project_path)
      res.json(messages)
    } catch (err) {
      res.status(500).json({ error: 'Failed to read transcript' })
    }
  })

  return router
}
