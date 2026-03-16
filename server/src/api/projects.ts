import { Router } from 'express'
import { readSessionMetas, readFacets, mergeSessions, aggregateProjects } from '../lib/reader.js'

export function createProjectsRouter(claudeDir: string): Router {
  const router = Router()

  router.get('/', async (_req, res) => {
    try {
      const metas = await readSessionMetas(claudeDir)
      const facets = await readFacets(claudeDir)
      const sessions = mergeSessions(metas, facets)
      const projects = aggregateProjects(sessions)
      res.json(projects)
    } catch (err) {
      res.status(500).json({ error: 'Failed to read projects' })
    }
  })

  return router
}
