import { describe, it, expect } from 'vitest'
import { readSessionMetas, readFacets, readStatsCache, mergeSessions } from '../lib/reader.js'

const CLAUDE_DIR = process.env.HOME + '/.claude'

describe('reader', () => {
  it('reads session-meta files', async () => {
    const metas = await readSessionMetas(CLAUDE_DIR)
    expect(metas.length).toBeGreaterThan(0)
    expect(metas[0]).toHaveProperty('session_id')
    expect(metas[0]).toHaveProperty('project_path')
    expect(metas[0]).toHaveProperty('input_tokens')
  })

  it('reads facets files', async () => {
    const facets = await readFacets(CLAUDE_DIR)
    expect(facets.length).toBeGreaterThan(0)
    expect(facets[0]).toHaveProperty('session_id')
    expect(facets[0]).toHaveProperty('outcome')
  })

  it('reads stats-cache', async () => {
    const stats = await readStatsCache(CLAUDE_DIR)
    expect(stats).toHaveProperty('totalSessions')
    expect(stats).toHaveProperty('dailyActivity')
    expect(stats).toHaveProperty('hourCounts')
    expect(stats.version).toBe(2)
  })

  it('merges session-meta with facets', async () => {
    const metas = await readSessionMetas(CLAUDE_DIR)
    const facets = await readFacets(CLAUDE_DIR)
    const sessions = mergeSessions(metas, facets)

    expect(sessions.length).toBe(metas.length)
    const withFacet = sessions.filter(s => s.outcome !== undefined)
    expect(withFacet.length).toBeGreaterThan(0)
    const withoutFacet = sessions.filter(s => s.outcome === undefined)
    expect(withoutFacet.length).toBeGreaterThan(0)

    // Every session should have cache token fields
    for (const s of sessions) {
      expect(s).toHaveProperty('cache_read_tokens')
      expect(s).toHaveProperty('cache_write_tokens')
      expect(typeof s.cache_read_tokens).toBe('number')
      expect(typeof s.cache_write_tokens).toBe('number')
    }
  })
})
