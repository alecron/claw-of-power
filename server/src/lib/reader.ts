import fs from 'node:fs/promises'
import path from 'node:path'
import readline from 'node:readline'
import { createReadStream } from 'node:fs'
import { FileCache } from './cache.js'
import { calculateCost } from './pricing.js'
import type { SessionMeta, Facet, Session, Stats, TranscriptMessage, ProjectSummary } from './types.js'

const metaCache = new FileCache<SessionMeta>()
const facetCache = new FileCache<Facet>()
const statsFileCache = new FileCache<Stats>()
const modelCache = new Map<string, string>()

export async function readSessionMetas(claudeDir: string): Promise<SessionMeta[]> {
  const dir = path.join(claudeDir, 'usage-data', 'session-meta')
  const files = await fs.readdir(dir).catch(() => [])
  const metas: SessionMeta[] = []

  for (const file of files) {
    if (!file.endsWith('.json')) continue
    const filePath = path.join(dir, file)
    const stat = await fs.stat(filePath)

    const cached = metaCache.get(filePath, stat.size, stat.mtimeMs)
    if (cached) { metas.push(cached); continue }

    try {
      const content = await fs.readFile(filePath, 'utf-8')
      const meta: SessionMeta = JSON.parse(content)
      metaCache.set(filePath, stat.size, stat.mtimeMs, meta)
      metas.push(meta)
    } catch {
      console.warn(`[reader] Skipping corrupt session-meta: ${file}`)
    }
  }
  return metas
}

export async function readFacets(claudeDir: string): Promise<Facet[]> {
  const dir = path.join(claudeDir, 'usage-data', 'facets')
  const files = await fs.readdir(dir).catch(() => [])
  const facets: Facet[] = []

  for (const file of files) {
    if (!file.endsWith('.json')) continue
    const filePath = path.join(dir, file)
    const stat = await fs.stat(filePath)

    const cached = facetCache.get(filePath, stat.size, stat.mtimeMs)
    if (cached) { facets.push(cached); continue }

    try {
      const content = await fs.readFile(filePath, 'utf-8')
      const facet: Facet = JSON.parse(content)
      facetCache.set(filePath, stat.size, stat.mtimeMs, facet)
      facets.push(facet)
    } catch {
      console.warn(`[reader] Skipping corrupt facet: ${file}`)
    }
  }
  return facets
}

export async function readStatsCache(claudeDir: string): Promise<Stats> {
  const filePath = path.join(claudeDir, 'stats-cache.json')
  const stat = await fs.stat(filePath)

  const cached = statsFileCache.get(filePath, stat.size, stat.mtimeMs)
  if (cached) return cached

  const content = await fs.readFile(filePath, 'utf-8')
  const stats = JSON.parse(content) as Stats
  if (stats.version !== 2) throw new Error(`Unsupported stats-cache version: ${stats.version}`)

  statsFileCache.set(filePath, stat.size, stat.mtimeMs, stats)
  return stats
}

export function mergeSessions(metas: SessionMeta[], facets: Facet[]): Session[] {
  const facetMap = new Map(facets.map(f => [f.session_id, f]))

  return metas.map(meta => {
    const facet = facetMap.get(meta.session_id)
    const model = modelCache.get(meta.session_id)

    const cost = model
      ? calculateCost({
          model,
          inputTokens: meta.input_tokens,
          outputTokens: meta.output_tokens,
          cacheReadTokens: 0,
          cacheWriteTokens: 0,
        })
      : 0

    return {
      ...meta,
      ...(facet ? {
        underlying_goal: facet.underlying_goal,
        goal_categories: facet.goal_categories,
        outcome: facet.outcome,
        user_satisfaction_counts: facet.user_satisfaction_counts,
        claude_helpfulness: facet.claude_helpfulness,
        session_type: facet.session_type,
        friction_counts: facet.friction_counts,
        friction_detail: facet.friction_detail,
        primary_success: facet.primary_success,
        brief_summary: facet.brief_summary,
      } : {}),
      estimated_cost_usd: cost,
      model,
    }
  })
}

export async function preloadModels(claudeDir: string, metas: SessionMeta[]): Promise<void> {
  for (const meta of metas) {
    if (modelCache.has(meta.session_id)) continue
    await extractModel(claudeDir, meta.session_id, meta.project_path)
  }
}

export async function extractModel(claudeDir: string, sessionId: string, projectPath: string): Promise<string | undefined> {
  const cached = modelCache.get(sessionId)
  if (cached) return cached

  const encoded = projectPath.replace(/[/.]/g, '-')
  const projectDir = path.join(claudeDir, 'projects', encoded)

  const files = await fs.readdir(projectDir).catch(() => [])
  const jsonlFile = files.find(f => f === `${sessionId}.jsonl`)
  if (!jsonlFile) return undefined

  const filePath = path.join(projectDir, jsonlFile)
  const stream = createReadStream(filePath, { encoding: 'utf-8' })
  const rl = readline.createInterface({ input: stream })

  let lineCount = 0
  try {
    for await (const line of rl) {
      if (++lineCount > 50) break
      try {
        const record = JSON.parse(line)
        if (record.type === 'assistant' && record.message?.model) {
          const model = record.message.model
          modelCache.set(sessionId, model)
          rl.close()
          return model
        }
      } catch { /* skip malformed */ }
    }
  } finally {
    rl.close()
  }
  return undefined
}

export async function readTranscript(claudeDir: string, sessionId: string, projectPath: string): Promise<TranscriptMessage[]> {
  const encoded = projectPath.replace(/[/.]/g, '-')
  const projectDir = path.join(claudeDir, 'projects', encoded)

  const files = await fs.readdir(projectDir).catch(() => [])
  const jsonlFile = files.find(f => f === `${sessionId}.jsonl`)
  if (!jsonlFile) return []

  const filePath = path.join(projectDir, jsonlFile)
  const stream = createReadStream(filePath, { encoding: 'utf-8' })
  const rl = readline.createInterface({ input: stream })
  const messages: TranscriptMessage[] = []

  try {
    for await (const line of rl) {
      if (line.length > 512_000) continue
      try {
        const record = JSON.parse(line)
        if (record.type === 'user' || record.type === 'assistant') {
          const content = Array.isArray(record.message?.content)
            ? record.message.content.filter((c: any) => c.type === 'text').map((c: any) => c.text).join('\n')
            : typeof record.message?.content === 'string' ? record.message.content : ''

          const tools = record.type === 'assistant' && Array.isArray(record.message?.content)
            ? record.message.content.filter((c: any) => c.type === 'tool_use').map((c: any) => c.name)
            : []

          messages.push({
            role: record.type as 'user' | 'assistant',
            content,
            timestamp: record.timestamp,
            tokens: record.message?.usage
              ? { input: record.message.usage.input_tokens, output: record.message.usage.output_tokens }
              : undefined,
            tools: tools.length > 0 ? tools : undefined,
          })
        }
      } catch { /* skip malformed */ }
    }
  } finally {
    rl.close()
  }
  return messages
}

export function aggregateProjects(sessions: Session[]): ProjectSummary[] {
  const map = new Map<string, ProjectSummary>()

  for (const s of sessions) {
    const existing = map.get(s.project_path)
    if (existing) {
      existing.sessionCount++
      existing.totalCost += s.estimated_cost_usd
      existing.totalTokens += s.input_tokens + s.output_tokens
      existing.linesAdded += s.lines_added
      existing.linesRemoved += s.lines_removed
      if (s.start_time > existing.lastActive) existing.lastActive = s.start_time
    } else {
      map.set(s.project_path, {
        path: s.project_path,
        sessionCount: 1,
        totalCost: s.estimated_cost_usd,
        totalTokens: s.input_tokens + s.output_tokens,
        lastActive: s.start_time,
        linesAdded: s.lines_added,
        linesRemoved: s.lines_removed,
      })
    }
  }
  return Array.from(map.values()).sort((a, b) => b.sessionCount - a.sessionCount)
}
