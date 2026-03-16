import { Router } from 'express'
import { readSessionMetas, readFacets, mergeSessions } from '../lib/reader.js'

export function createSessionsRouter(claudeDir: string): Router {
  const router = Router()

  router.get('/', async (req, res) => {
    try {
      const metas = await readSessionMetas(claudeDir)
      const facets = await readFacets(claudeDir)
      const sessions = mergeSessions(metas, facets)

      let filtered = sessions
      const { project, from, to, outcome, sort, order } = req.query

      if (project) filtered = filtered.filter(s => s.project_path.includes(project as string))
      if (from) filtered = filtered.filter(s => s.start_time >= (from as string))
      if (to) filtered = filtered.filter(s => s.start_time <= (to as string))
      if (outcome) filtered = filtered.filter(s => s.outcome === outcome)

      const sortField = (sort as string) || 'start_time'
      const sortOrder = (order as string) === 'asc' ? 1 : -1
      filtered.sort((a, b) => {
        const aVal = (a as any)[sortField]
        const bVal = (b as any)[sortField]
        if (typeof aVal === 'string') return aVal.localeCompare(bVal) * sortOrder
        return ((aVal ?? 0) - (bVal ?? 0)) * sortOrder
      })

      res.json(filtered)
    } catch (err) {
      res.status(500).json({ error: 'Failed to read sessions' })
    }
  })

  return router
}
