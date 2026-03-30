export interface SessionMeta {
  session_id: string
  project_path: string
  start_time: string
  duration_minutes: number
  user_message_count: number
  assistant_message_count: number
  tool_counts: Record<string, number>
  languages: Record<string, number>
  git_commits: number
  git_pushes: number
  input_tokens: number
  output_tokens: number
  lines_added: number
  lines_removed: number
  files_modified: number
  message_hours: number[]
  first_prompt: string
  uses_task_agent: boolean
  uses_mcp: boolean
  uses_web_search: boolean
  uses_web_fetch: boolean
  user_interruptions: number
  tool_errors: number
  tool_error_categories: Record<string, number>
  summary?: string
}

export interface Facet {
  session_id: string
  underlying_goal: string
  goal_categories: Record<string, number>
  outcome: 'fully_achieved' | 'mostly_achieved' | 'partially_achieved' | 'not_achieved'
  user_satisfaction_counts: Record<string, number>
  claude_helpfulness: string
  session_type: string
  friction_counts: Record<string, number>
  friction_detail: string
  primary_success?: string
  brief_summary: string
}

export interface SessionTokenUsage {
  model: string
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
}

export interface Session extends SessionMeta {
  underlying_goal?: string
  goal_categories?: Record<string, number>
  outcome?: 'fully_achieved' | 'mostly_achieved' | 'partially_achieved' | 'not_achieved'
  user_satisfaction_counts?: Record<string, number>
  claude_helpfulness?: string
  session_type?: string
  friction_counts?: Record<string, number>
  friction_detail?: string
  primary_success?: string
  brief_summary?: string
  estimated_cost_usd: number
  model?: string
  cache_read_tokens: number
  cache_write_tokens: number
}

export interface Stats {
  version: number
  totalSessions: number
  totalMessages: number
  firstSessionDate: string
  lastComputedDate: string
  dailyActivity: Array<{
    date: string
    messageCount: number
    sessionCount: number
    toolCallCount: number
  }>
  dailyModelTokens: Array<{
    date: string
    tokensByModel: Record<string, number>
  }>
  modelUsage: Record<string, {
    inputTokens: number
    outputTokens: number
    cacheReadInputTokens: number
    cacheCreationInputTokens: number
    webSearchRequests: number
    costUSD: number
  }>
  hourCounts: Record<string, number>
  longestSession: {
    sessionId: string
    duration: number
    messageCount: number
    timestamp: string
  }
}

export interface ModelPricing {
  input: number
  output: number
  cache_read: number
  cache_write: number
}

export interface TranscriptMessage {
  role: 'user' | 'assistant'
  content: string
  timestamp: string
  tokens?: { input: number; output: number }
  tools?: string[]
}

export interface ProjectSummary {
  path: string
  sessionCount: number
  totalCost: number
  totalTokens: number
  lastActive: string
  linesAdded: number
  linesRemoved: number
}

export interface EfficiencyMetrics {
  costPerLOC: number | null
  tokensPerMessage: number
  outcomeRates: Record<string, number>
  avgCostByModel: Record<string, number>
  sessionEfficiency: number
  prevMonth: {
    totalSessions: number
    totalMessages: number
    totalCost: number
    totalTokens: number
    netLOC: number
  } | null
  sparklines: {
    sessions: number[]
    cost: number[]
    tokens: number[]
    messages: number[]
    loc: number[]
    months: string[]
  }
}
