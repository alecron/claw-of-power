import { format, subMonths } from 'date-fns'
import type { Session, EfficiencyMetrics } from './types.js'

export function computeEfficiencyMetrics(sessions: Session[]): EfficiencyMetrics {
  const totalCost = sessions.reduce((s, x) => s + x.estimated_cost_usd, 0)
  const totalMessages = sessions.reduce((s, x) => s + x.user_message_count + x.assistant_message_count, 0)
  const totalTokens = sessions.reduce((s, x) => s + x.input_tokens + x.output_tokens, 0)
  const netLOC = sessions.reduce((s, x) => s + (x.lines_added - x.lines_removed), 0)

  const costPerLOC = netLOC !== 0 ? totalCost / netLOC : null
  const tokensPerMessage = totalMessages > 0 ? Math.round(totalTokens / totalMessages) : 0

  const totalInput = sessions.reduce((s, x) => s + x.input_tokens, 0)
  const totalOutput = sessions.reduce((s, x) => s + x.output_tokens, 0)
  const sessionEfficiency = totalInput > 0 ? totalOutput / totalInput : 0

  const outcomeRates: Record<string, number> = {}
  const total = sessions.length
  if (total > 0) {
    const counts: Record<string, number> = {}
    for (const s of sessions) {
      const key = s.outcome ?? 'unknown'
      counts[key] = (counts[key] ?? 0) + 1
    }
    for (const [key, count] of Object.entries(counts)) {
      outcomeRates[key] = (count / total) * 100
    }
  }

  const avgCostByModel: Record<string, number> = {}
  const modelCounts: Record<string, { total: number; count: number }> = {}
  for (const s of sessions) {
    const model = s.model ?? 'unknown'
    if (!modelCounts[model]) modelCounts[model] = { total: 0, count: 0 }
    modelCounts[model].total += s.estimated_cost_usd
    modelCounts[model].count++
  }
  for (const [model, data] of Object.entries(modelCounts)) {
    avgCostByModel[model] = data.total / data.count
  }

  const now = new Date()
  const months: string[] = []
  for (let i = 5; i >= 0; i--) {
    months.push(format(subMonths(now, i), 'yyyy-MM'))
  }

  const monthBuckets = new Map<string, Session[]>()
  for (const m of months) monthBuckets.set(m, [])
  for (const s of sessions) {
    const m = s.start_time.slice(0, 7)
    if (monthBuckets.has(m)) monthBuckets.get(m)!.push(s)
  }

  const sparkSessions: number[] = []
  const sparkCost: number[] = []
  const sparkTokens: number[] = []
  const sparkMessages: number[] = []
  const sparkLoc: number[] = []

  for (const m of months) {
    const bucket = monthBuckets.get(m)!
    sparkSessions.push(bucket.length)
    sparkCost.push(bucket.reduce((s, x) => s + x.estimated_cost_usd, 0))
    sparkTokens.push(bucket.reduce((s, x) => s + x.input_tokens + x.output_tokens, 0))
    sparkMessages.push(bucket.reduce((s, x) => s + x.user_message_count + x.assistant_message_count, 0))
    sparkLoc.push(bucket.reduce((s, x) => s + (x.lines_added - x.lines_removed), 0))
  }

  const prevMonthKey = format(subMonths(now, 1), 'yyyy-MM')
  const prevMonthSessions = sessions.filter(s => s.start_time.startsWith(prevMonthKey))
  const prevMonth = prevMonthSessions.length > 0 ? {
    totalSessions: prevMonthSessions.length,
    totalMessages: prevMonthSessions.reduce((s, x) => s + x.user_message_count + x.assistant_message_count, 0),
    totalCost: prevMonthSessions.reduce((s, x) => s + x.estimated_cost_usd, 0),
    totalTokens: prevMonthSessions.reduce((s, x) => s + x.input_tokens + x.output_tokens, 0),
    netLOC: prevMonthSessions.reduce((s, x) => s + (x.lines_added - x.lines_removed), 0),
  } : null

  return {
    costPerLOC,
    tokensPerMessage,
    outcomeRates,
    avgCostByModel,
    sessionEfficiency,
    prevMonth,
    sparklines: {
      sessions: sparkSessions,
      cost: sparkCost,
      tokens: sparkTokens,
      messages: sparkMessages,
      loc: sparkLoc,
      months,
    },
  }
}
