import { spawn } from 'node:child_process'
import { readSessionMetas, readFacets, mergeSessions } from './reader.js'
import { computeEfficiencyMetrics } from './efficiency.js'
import type { Session } from './types.js'

export interface CoachRequest {
  type: 'analyze_usage' | 'analyze_project' | 'cost_optimization' | 'custom'
  projectPath?: string
  customPrompt?: string
  timeRange?: 'week' | 'month' | 'all'
}

export async function buildCoachPrompt(claudeDir: string, request: CoachRequest): Promise<string> {
  const metas = await readSessionMetas(claudeDir)
  const facets = await readFacets(claudeDir)
  const sessions = mergeSessions(metas, facets)
  const efficiency = computeEfficiencyMetrics(sessions)

  // Filter by time range
  let filtered = sessions
  if (request.timeRange === 'week') {
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
    filtered = sessions.filter(s => s.start_time >= weekAgo)
  } else if (request.timeRange === 'month') {
    const monthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
    filtered = sessions.filter(s => s.start_time >= monthAgo)
  }

  // Filter by project if specified
  if (request.projectPath) {
    filtered = filtered.filter(s => s.project_path === request.projectPath)
  }

  const summary = buildDataSummary(filtered, efficiency)

  const baseContext = `You are an AI coach analyzing Claude Code usage patterns. You have access to the user's session history and metrics. Your job is to provide actionable, specific insights — not generic advice. Reference actual numbers and patterns from the data.

## Session Data Summary
${summary}`

  switch (request.type) {
    case 'analyze_usage':
      return `${baseContext}

## Task
Analyze this user's Claude Code usage patterns and provide:
1. **Productivity Patterns** — When are they most productive? What session lengths work best? Which models give the best outcomes for cost?
2. **Anti-patterns** — Are there patterns that lead to abandoned sessions or wasted tokens? Long sessions that should have been split? Missing context that causes retries?
3. **Feature Recommendations** — Based on their tool usage, what Claude Code features should they learn? Consider: subagents, MCP servers, custom slash commands, CLAUDE.md files, hooks, plan mode.
4. **Cost Optimization** — Could they use cheaper models for certain tasks? Are they over-using expensive models?
5. **Top 3 Actionable Tips** — Specific, numbered tips based on their actual data.

Be direct and specific. Use the actual numbers.`

    case 'analyze_project':
      return `${baseContext}

## Task
Analyze the sessions for project "${request.projectPath}" and provide:
1. **Project Health** — How much time and money has been spent? Is the trend going up or down?
2. **Session Patterns** — What types of work happen here? (debugging, features, refactoring)
3. **Efficiency** — How productive are sessions in this project vs overall?
4. **Recommendations** — Specific suggestions for this project's workflow.`

    case 'cost_optimization':
      return `${baseContext}

## Task
Do a detailed cost analysis:
1. **Spending Breakdown** — Where is the money going? Which models, projects, session types?
2. **Waste Identification** — Sessions with high cost but low outcome. Token-heavy sessions that could be leaner.
3. **Model Selection** — For each type of work, which model gives the best value?
4. **Savings Plan** — Concrete steps to reduce costs by 20%+ without losing productivity.`

    case 'custom':
      return `${baseContext}

## Task
${request.customPrompt}`
  }
}

function buildDataSummary(sessions: Session[], efficiency: ReturnType<typeof computeEfficiencyMetrics>): string {
  const total = sessions.length
  if (total === 0) return 'No sessions found for this time range.'

  const totalCost = sessions.reduce((s, x) => s + x.estimated_cost_usd, 0)
  const totalTokens = sessions.reduce((s, x) => s + x.input_tokens + x.output_tokens, 0)
  const totalMessages = sessions.reduce((s, x) => s + x.user_message_count + x.assistant_message_count, 0)
  const netLOC = sessions.reduce((s, x) => s + (x.lines_added - x.lines_removed), 0)
  const avgDuration = sessions.reduce((s, x) => s + x.duration_minutes, 0) / total

  // Outcome breakdown
  const outcomes: Record<string, number> = {}
  for (const s of sessions) {
    const key = s.outcome ?? 'unknown'
    outcomes[key] = (outcomes[key] ?? 0) + 1
  }

  // Model breakdown
  const modelCosts: Record<string, { count: number; cost: number }> = {}
  for (const s of sessions) {
    const m = s.model ?? 'unknown'
    if (!modelCosts[m]) modelCosts[m] = { count: 0, cost: 0 }
    modelCosts[m].count++
    modelCosts[m].cost += s.estimated_cost_usd
  }

  // Project breakdown (top 5)
  const projectCosts: Record<string, { count: number; cost: number }> = {}
  for (const s of sessions) {
    const p = s.project_path.split('/').slice(-2).join('/')
    if (!projectCosts[p]) projectCosts[p] = { count: 0, cost: 0 }
    projectCosts[p].count++
    projectCosts[p].cost += s.estimated_cost_usd
  }
  const topProjects = Object.entries(projectCosts)
    .sort(([, a], [, b]) => b.cost - a.cost)
    .slice(0, 5)

  // Tool usage
  const toolTotals: Record<string, number> = {}
  for (const s of sessions) {
    for (const [tool, count] of Object.entries(s.tool_counts)) {
      toolTotals[tool] = (toolTotals[tool] ?? 0) + count
    }
  }
  const topTools = Object.entries(toolTotals).sort(([, a], [, b]) => b - a).slice(0, 10)

  // Feature adoption
  const featureUse = {
    taskAgent: sessions.filter(s => s.uses_task_agent).length,
    mcp: sessions.filter(s => s.uses_mcp).length,
    webSearch: sessions.filter(s => s.uses_web_search).length,
    webFetch: sessions.filter(s => s.uses_web_fetch).length,
  }

  // Sessions with high cost but bad outcome
  const wasteful = sessions
    .filter(s => s.outcome === 'not_achieved' || s.outcome === 'partially_achieved')
    .sort((a, b) => b.estimated_cost_usd - a.estimated_cost_usd)
    .slice(0, 5)

  return `
Total sessions: ${total}
Total cost: $${totalCost.toFixed(2)}
Total tokens: ${(totalTokens / 1_000_000).toFixed(1)}M
Total messages: ${totalMessages}
Net LOC: ${netLOC}
Avg session duration: ${avgDuration.toFixed(0)} min
Cost per LOC: ${efficiency.costPerLOC ? '$' + efficiency.costPerLOC.toFixed(4) : 'N/A'}
Tokens per message: ${efficiency.tokensPerMessage}

### Outcomes
${Object.entries(outcomes).map(([k, v]) => `- ${k}: ${v} (${((v / total) * 100).toFixed(0)}%)`).join('\n')}

### Model Usage
${Object.entries(modelCosts).map(([m, d]) => `- ${m}: ${d.count} sessions, $${d.cost.toFixed(2)}`).join('\n')}

### Top Projects
${topProjects.map(([p, d]) => `- ${p}: ${d.count} sessions, $${d.cost.toFixed(2)}`).join('\n')}

### Top Tools
${topTools.map(([t, c]) => `- ${t}: ${c} calls`).join('\n')}

### Feature Adoption
- Task agents: ${featureUse.taskAgent}/${total} sessions (${((featureUse.taskAgent / total) * 100).toFixed(0)}%)
- MCP: ${featureUse.mcp}/${total} sessions
- Web search: ${featureUse.webSearch}/${total} sessions
- Web fetch: ${featureUse.webFetch}/${total} sessions

### Costly Underperforming Sessions
${wasteful.length > 0 ? wasteful.map(s => `- ${s.underlying_goal ?? s.first_prompt?.slice(0, 80) ?? 'unknown'}: $${s.estimated_cost_usd.toFixed(2)}, outcome: ${s.outcome}, ${s.duration_minutes}min`).join('\n') : 'None found'}
`
}

export function spawnCoach(
  prompt: string,
  onData: (chunk: string) => void,
  onDone: () => void,
  onError: (err: string) => void,
): { kill: () => void } {
  // Use claude in print mode: claude -p "prompt" streams response to stdout
  const proc = spawn('claude', ['-p', prompt], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env },
  })

  proc.stdout.on('data', (data: Buffer) => {
    onData(data.toString())
  })

  proc.stderr.on('data', (_data: Buffer) => {
    // Ignore stderr noise from claude CLI (progress indicators, etc)
  })

  proc.on('close', (code) => {
    if (code === 0) {
      onDone()
    } else {
      onError(`Coach process exited with code ${code}`)
    }
  })

  proc.on('error', (err) => {
    onError(`Failed to spawn coach: ${err.message}`)
  })

  return { kill: () => proc.kill('SIGTERM') }
}
