import { Router } from 'express'
import { readStatsCache, readSessionMetas, readFacets, mergeSessions } from '../lib/reader.js'
import { calculateCost, normalizeModelName } from '../lib/pricing.js'
import { computeEfficiencyMetrics } from '../lib/efficiency.js'

export function createStatsRouter(claudeDir: string): Router {
  const router = Router()

  router.get('/', async (_req, res) => {
    try {
      const stats = await readStatsCache(claudeDir)
      let totalCost = 0
      for (const [model, usage] of Object.entries(stats.modelUsage)) {
        totalCost += calculateCost({
          model: normalizeModelName(model),
          inputTokens: usage.inputTokens,
          outputTokens: usage.outputTokens,
          cacheReadTokens: usage.cacheReadInputTokens,
          cacheWriteTokens: usage.cacheCreationInputTokens,
        })
      }

      const metas = await readSessionMetas(claudeDir)
      const facets = await readFacets(claudeDir)
      const sessions = mergeSessions(metas, facets)
      const efficiency = computeEfficiencyMetrics(sessions)

      res.json({ ...stats, totalEstimatedCost: totalCost, efficiency })
    } catch (err) {
      res.status(500).json({ error: 'Failed to read stats' })
    }
  })

  return router
}
