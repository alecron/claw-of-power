import fs from 'node:fs/promises'
import path from 'node:path'
import readline from 'node:readline'
import { createReadStream } from 'node:fs'
import { FileCache } from './cache.js'
import { calculateCost } from './pricing.js'
import type { SessionMeta, Facet, Session, Stats, TranscriptMessage, ProjectSummary, SessionTokenUsage } from './types.js'

const metaCache = new FileCache<SessionMeta>()
const facetCache = new FileCache<Facet>()
const statsFileCache = new FileCache<Stats>()
const modelCache = new Map<string, string>()
const tokenUsageCache = new Map<string, SessionTokenUsage>()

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
    const usage = tokenUsageCache.get(meta.session_id)

    const inputTokens = usage?.inputTokens ?? meta.input_tokens
    const outputTokens = usage?.outputTokens ?? meta.output_tokens
    const cacheReadTokens = usage?.cacheReadTokens ?? 0
    const cacheWriteTokens = usage?.cacheWriteTokens ?? 0

    const cost = model
      ? calculateCost({
          model,
          inputTokens,
          outputTokens,
          cacheReadTokens,
          cacheWriteTokens,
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
      cache_read_tokens: cacheReadTokens,
      cache_write_tokens: cacheWriteTokens,
    }
  })
}

export async function preloadSessionData(claudeDir: string, metas: SessionMeta[]): Promise<void> {
  let scanned = 0
  const total = metas.length
  for (const meta of metas) {
    if (tokenUsageCache.has(meta.session_id)) { scanned++; continue }
    await scanJsonl(claudeDir, meta.session_id, meta.project_path)
    scanned++
    if (scanned % 25 === 0) console.log(`[reader] Scanned ${scanned}/${total} JSONL files`)
  }
  console.log(`[reader] Finished scanning ${total} JSONL files`)
}

async function scanJsonl(claudeDir: string, sessionId: string, projectPath: string): Promise<void> {
  const encoded = projectPath.replace(/[/.]/g, '-')
  const projectDir = path.join(claudeDir, 'projects', encoded)

  const files = await fs.readdir(projectDir).catch(() => [])
  const jsonlFile = files.find(f => f === `${sessionId}.jsonl`)
  if (!jsonlFile) {
    tokenUsageCache.set(sessionId, { model: '', inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 })
    return
  }

  const filePath = path.join(projectDir, jsonlFile)
  const stream = createReadStream(filePath, { encoding: 'utf-8' })
  const rl = readline.createInterface({ input: stream })

  let model = ''
  // Deduplicate by requestId: streaming may produce multiple records per request.
  // Keep the last one (final token snapshot).
  const usageByRequest = new Map<string, { input: number; output: number; cacheRead: number; cacheWrite: number }>()

  try {
    for await (const line of rl) {
      if (line.length > 512_000) continue
      try {
        const record = JSON.parse(line)
        if (record.type === 'assistant') {
          if (!model && record.message?.model) {
            model = record.message.model
          }
          if (record.message?.usage) {
            const u = record.message.usage
            const requestId = record.requestId ?? record.message?.id ?? `anon-${usageByRequest.size}`
            usageByRequest.set(requestId, {
              input: u.input_tokens ?? 0,
              output: u.output_tokens ?? 0,
              cacheRead: u.cache_read_input_tokens ?? 0,
              cacheWrite: u.cache_creation_input_tokens ?? 0,
            })
          }
        }
      } catch { /* skip malformed */ }
    }
  } finally {
    rl.close()
  }

  let inputTokens = 0
  let outputTokens = 0
  let cacheReadTokens = 0
  let cacheWriteTokens = 0
  for (const u of usageByRequest.values()) {
    inputTokens += u.input
    outputTokens += u.output
    cacheReadTokens += u.cacheRead
    cacheWriteTokens += u.cacheWrite
  }

  if (model) modelCache.set(sessionId, model)
  tokenUsageCache.set(sessionId, { model, inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens })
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
            ? record.message.content
                .filter((c: any) => c.type === 'text' || c.type === 'thinking')
                .map((c: any) => c.type === 'thinking' ? c.thinking : c.text)
                .join('\n')
            : typeof record.message?.content === 'string' ? record.message.content : ''

          const tools = record.type === 'assistant' && Array.isArray(record.message?.content)
            ? record.message.content.filter((c: any) => c.type === 'tool_use').map((c: any) => c.name)
            : []

          // Skip messages with no text content and no tools
          if (!content && tools.length === 0) continue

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
