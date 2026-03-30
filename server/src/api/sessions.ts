import { Router } from 'express'
import express from 'express'
import { readSessionMetas, readFacets, mergeSessions } from '../lib/reader.js'
import { archiveSession, restoreSession, listArchivedSessions, readArchivedSessionMeta } from '../lib/archive.js'

export function createSessionsRouter(claudeDir: string): Router {
  const router = Router()

  router.use(express.json())

  router.get('/', async (req, res) => {
    try {
      const metas = await readSessionMetas(claudeDir)
      const facets = await readFacets(claudeDir)
      const sessions = mergeSessions(metas, facets)

      let filtered = sessions
      const { project, from, to, outcome, sort, order, q } = req.query

      if (q) {
        const query = (q as string).toLowerCase()
        filtered = filtered.filter(s =>
          (s.underlying_goal?.toLowerCase().includes(query)) ||
          (s.brief_summary?.toLowerCase().includes(query)) ||
          (s.first_prompt?.toLowerCase().includes(query))
        )
      }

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

  router.get('/archived', async (_req, res) => {
    try {
      const ids = await listArchivedSessions(claudeDir)
      res.json(ids)
    } catch (err) {
      res.status(500).json({ error: 'Failed to list archived sessions' })
    }
  })

  router.get('/export', async (req, res) => {
    try {
      const metas = await readSessionMetas(claudeDir)
      const facets = await readFacets(claudeDir)
      const sessions = mergeSessions(metas, facets)

      let filtered = sessions
      const { project, from, to, outcome, q } = req.query

      if (q) {
        const query = (q as string).toLowerCase()
        filtered = filtered.filter(s =>
          (s.underlying_goal?.toLowerCase().includes(query)) ||
          (s.brief_summary?.toLowerCase().includes(query)) ||
          (s.first_prompt?.toLowerCase().includes(query))
        )
      }

      if (project) filtered = filtered.filter(s => s.project_path.includes(project as string))
      if (from) filtered = filtered.filter(s => s.start_time >= (from as string))
      if (to) filtered = filtered.filter(s => s.start_time <= (to as string))
      if (outcome) filtered = filtered.filter(s => s.outcome === outcome)

      filtered.sort((a, b) => b.start_time.localeCompare(a.start_time))

      const format = req.query.format || 'json'
      if (format === 'csv') {
        const headers = ['session_id', 'start_time', 'project_path', 'duration_minutes', 'model', 'outcome', 'estimated_cost_usd', 'input_tokens', 'output_tokens', 'lines_added', 'lines_removed']
        const rows = filtered.map(s => headers.map(h => JSON.stringify((s as any)[h] ?? '')).join(','))
        res.setHeader('Content-Type', 'text/csv')
        res.setHeader('Content-Disposition', 'attachment; filename=sessions.csv')
        res.send([headers.join(','), ...rows].join('\n'))
      } else {
        res.setHeader('Content-Disposition', 'attachment; filename=sessions.json')
        res.json(filtered)
      }
    } catch (err) {
      res.status(500).json({ error: 'Failed to export sessions' })
    }
  })

  router.post('/archive', async (req, res) => {
    try {
      const { sessionIds } = req.body as { sessionIds: string[] }
      if (!Array.isArray(sessionIds) || sessionIds.length === 0) {
        return res.status(400).json({ error: 'sessionIds must be a non-empty array' })
      }

      const metas = await readSessionMetas(claudeDir)
      const results: { id: string; status: string }[] = []

      for (const id of sessionIds) {
        const meta = metas.find(m => m.session_id === id)
        if (!meta) {
          results.push({ id, status: 'not_found' })
          continue
        }
        await archiveSession(claudeDir, id, meta.project_path)
        results.push({ id, status: 'archived' })
      }

      res.json({ results })
    } catch (err) {
      res.status(500).json({ error: 'Failed to archive sessions' })
    }
  })

  router.post('/restore', async (req, res) => {
    try {
      const { sessionIds } = req.body as { sessionIds: string[] }
      if (!Array.isArray(sessionIds) || sessionIds.length === 0) {
        return res.status(400).json({ error: 'sessionIds must be a non-empty array' })
      }

      const results: { id: string; status: string }[] = []

      for (const id of sessionIds) {
        const archivedMeta = await readArchivedSessionMeta(claudeDir, id)
        if (!archivedMeta) {
          results.push({ id, status: 'not_found' })
          continue
        }
        await restoreSession(claudeDir, id, archivedMeta.project_path)
        results.push({ id, status: 'restored' })
      }

      res.json({ results })
    } catch (err) {
      res.status(500).json({ error: 'Failed to restore sessions' })
    }
  })

  return router
}
