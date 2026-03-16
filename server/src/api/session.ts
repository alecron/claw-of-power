import { Router } from 'express'
import { readSessionMetas, readFacets, mergeSessions, extractModel } from '../lib/reader.js'

export function createSessionRouter(claudeDir: string): Router {
  const router = Router()

  router.get('/:id', async (req, res) => {
    try {
      const metas = await readSessionMetas(claudeDir)
      const facets = await readFacets(claudeDir)
      const sessions = mergeSessions(metas, facets)
      const session = sessions.find(s => s.session_id === req.params.id)

      if (!session) return res.status(404).json({ error: 'Session not found' })

      if (!session.model) {
        session.model = await extractModel(claudeDir, session.session_id, session.project_path)
      }

      res.json(session)
    } catch (err) {
      res.status(500).json({ error: 'Failed to read session' })
    }
  })

  return router
}
