import { describe, it, expect } from 'vitest'
import { format, subMonths } from 'date-fns'
import { computeEfficiencyMetrics } from './efficiency.js'
import type { Session } from './types.js'

const now = new Date()
const thisMonth = format(now, 'yyyy-MM')
const lastMonth = format(subMonths(now, 1), 'yyyy-MM')

function makeSession(overrides: Partial<Session> = {}): Session {
  return {
    session_id: 'test-1',
    project_path: '/test',
    start_time: `${thisMonth}-15T10:00:00Z`,
    duration_minutes: 30,
    user_message_count: 5,
    assistant_message_count: 5,
    tool_counts: {},
    languages: {},
    git_commits: 1,
    git_pushes: 0,
    input_tokens: 10000,
    output_tokens: 5000,
    lines_added: 100,
    lines_removed: 20,
    files_modified: 3,
    message_hours: [10],
    first_prompt: 'test',
    uses_task_agent: false,
    uses_mcp: false,
    uses_web_search: false,
    uses_web_fetch: false,
    user_interruptions: 0,
    tool_errors: 0,
    tool_error_categories: {},
    estimated_cost_usd: 0.50,
    cache_read_tokens: 0,
    cache_write_tokens: 0,
    outcome: 'fully_achieved',
    model: 'claude-sonnet-4-5',
    ...overrides,
  }
}

describe('computeEfficiencyMetrics', () => {
  it('computes cost per LOC correctly', () => {
    const sessions = [
      makeSession({ estimated_cost_usd: 1.0, lines_added: 100, lines_removed: 20 }),
      makeSession({ session_id: 'test-2', estimated_cost_usd: 0.5, lines_added: 50, lines_removed: 10 }),
    ]
    const result = computeEfficiencyMetrics(sessions)
    expect(result.costPerLOC).toBeCloseTo(1.5 / 120, 5)
  })

  it('returns null costPerLOC when net LOC is zero', () => {
    const sessions = [makeSession({ lines_added: 10, lines_removed: 10 })]
    const result = computeEfficiencyMetrics(sessions)
    expect(result.costPerLOC).toBeNull()
  })

  it('computes tokens per message', () => {
    const sessions = [
      makeSession({ input_tokens: 10000, output_tokens: 5000, user_message_count: 5, assistant_message_count: 5 }),
    ]
    const result = computeEfficiencyMetrics(sessions)
    expect(result.tokensPerMessage).toBe(1500)
  })

  it('computes outcome rates as percentages', () => {
    const sessions = [
      makeSession({ outcome: 'fully_achieved' }),
      makeSession({ session_id: '2', outcome: 'fully_achieved' }),
      makeSession({ session_id: '3', outcome: 'not_achieved' }),
      makeSession({ session_id: '4', outcome: undefined }),
    ]
    const result = computeEfficiencyMetrics(sessions)
    expect(result.outcomeRates['fully_achieved']).toBeCloseTo(50, 0)
    expect(result.outcomeRates['not_achieved']).toBeCloseTo(25, 0)
    expect(result.outcomeRates['unknown']).toBeCloseTo(25, 0)
  })

  it('computes avg cost by model', () => {
    const sessions = [
      makeSession({ model: 'claude-opus-4-5', estimated_cost_usd: 2.0 }),
      makeSession({ session_id: '2', model: 'claude-opus-4-5', estimated_cost_usd: 4.0 }),
      makeSession({ session_id: '3', model: 'claude-sonnet-4-5', estimated_cost_usd: 0.5 }),
    ]
    const result = computeEfficiencyMetrics(sessions)
    expect(result.avgCostByModel['claude-opus-4-5']).toBeCloseTo(3.0, 5)
    expect(result.avgCostByModel['claude-sonnet-4-5']).toBeCloseTo(0.5, 5)
  })

  it('computes sparklines for last 6 months', () => {
    const twoMonthsAgo = format(subMonths(now, 2), 'yyyy-MM')
    const sessions = [
      makeSession({ start_time: `${thisMonth}-15T10:00:00Z`, estimated_cost_usd: 1.0 }),
      makeSession({ session_id: '2', start_time: `${lastMonth}-10T10:00:00Z`, estimated_cost_usd: 2.0 }),
      makeSession({ session_id: '3', start_time: `${twoMonthsAgo}-05T10:00:00Z`, estimated_cost_usd: 0.5 }),
    ]
    const result = computeEfficiencyMetrics(sessions)
    expect(result.sparklines.months.length).toBe(6)
    expect(result.sparklines.sessions.length).toBe(6)
    expect(result.sparklines.cost.length).toBe(6)
  })

  it('computes previous month totals', () => {
    const sessions = [
      makeSession({ start_time: `${thisMonth}-15T10:00:00Z`, estimated_cost_usd: 1.0, user_message_count: 5, assistant_message_count: 5 }),
      makeSession({ session_id: '2', start_time: `${lastMonth}-10T10:00:00Z`, estimated_cost_usd: 2.0, user_message_count: 10, assistant_message_count: 10 }),
    ]
    const result = computeEfficiencyMetrics(sessions)
    expect(result.prevMonth).not.toBeNull()
    expect(result.prevMonth!.totalSessions).toBe(1)
    expect(result.prevMonth!.totalCost).toBeCloseTo(2.0, 5)
  })
})
