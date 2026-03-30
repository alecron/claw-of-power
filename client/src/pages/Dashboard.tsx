import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '@/lib/api'
import { useAutoRefresh } from '@/lib/useAutoRefresh'
import StatsCards from '@/components/StatsCards'
import ActivityHeatmap from '@/components/ActivityHeatmap'
import CostChart from '@/components/CostChart'
import HourDistribution from '@/components/HourDistribution'
import ModelBreakdown from '@/components/ModelBreakdown'
import ProjectList from '@/components/ProjectList'
import MonthPicker from '@/components/MonthPicker'

export default function Dashboard() {
  const [stats, setStats] = useState<any>(null)
  const [sessions, setSessions] = useState<any[]>([])
  const [projects, setProjects] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null)
  const [efficiency, setEfficiency] = useState<any>(null)

  useEffect(() => {
    Promise.all([api.stats(), api.sessions(), api.projects()])
      .then(([s, sess, proj]) => {
        setStats(s)
        setSessions(sess)
        setProjects(proj)
        setEfficiency(s.efficiency ?? null)
      })
      .finally(() => setLoading(false))
  }, [])

  const reload = () => {
    Promise.all([api.stats(), api.sessions(), api.projects()])
      .then(([s, sess, proj]) => {
        setStats(s)
        setSessions(sess)
        setProjects(proj)
        setEfficiency(s.efficiency ?? null)
      })
  }
  useAutoRefresh(reload)

  const filteredSessions = useMemo(() => {
    if (!selectedMonth) return sessions
    return sessions.filter(s => s.start_time.startsWith(selectedMonth))
  }, [sessions, selectedMonth])

  const filteredHourCounts = useMemo(() => {
    if (!selectedMonth) return stats?.hourCounts ?? {}
    // Compute hour counts from filtered sessions' message_hours
    const counts: Record<string, number> = {}
    for (const s of filteredSessions) {
      if (s.message_hours) {
        for (const h of s.message_hours) {
          counts[String(h)] = (counts[String(h)] ?? 0) + 1
        }
      }
    }
    return counts
  }, [stats, selectedMonth, filteredSessions])

  const filteredModelUsage = useMemo(() => {
    if (!selectedMonth) return stats?.modelUsage ?? {}
    // Compute model usage from filtered sessions
    const usage: Record<string, { inputTokens: number; outputTokens: number }> = {}
    for (const s of filteredSessions) {
      const model = s.model ?? 'unknown'
      if (!usage[model]) usage[model] = { inputTokens: 0, outputTokens: 0 }
      usage[model].inputTokens += s.input_tokens
      usage[model].outputTokens += s.output_tokens
    }
    return usage
  }, [stats, selectedMonth, filteredSessions])

  const navigate = useNavigate()

  const drillDownToDate = (date: string) => {
    navigate(`/sessions?from=${date}&to=${date}`)
  }

  const drillDownToModel = (model: string) => {
    navigate(`/sessions?model=${model}`)
  }

  const drillDownToProject = (projectPath: string) => {
    navigate(`/sessions?project=${projectPath}`)
  }

  const filteredProjects = useMemo(() => {
    if (!selectedMonth) return projects
    // Recompute projects from filtered sessions
    const map = new Map<string, any>()
    for (const s of filteredSessions) {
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
    return Array.from(map.values()).sort((a: any, b: any) => b.sessionCount - a.sessionCount)
  }, [projects, selectedMonth, filteredSessions])

  if (loading) return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="h-8 w-40 animate-pulse rounded bg-muted" />
        <div className="h-8 w-48 animate-pulse rounded bg-muted" />
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-24 animate-pulse rounded-lg border bg-card" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="h-64 animate-pulse rounded-lg border bg-card" />
        <div className="h-64 animate-pulse rounded-lg border bg-card" />
      </div>
      <div className="h-32 animate-pulse rounded-lg border bg-card" />
    </div>
  )
  if (!stats) return <div className="p-6 text-destructive">Failed to load data</div>

  const totalSessions = filteredSessions.length
  const totalMessages = filteredSessions.reduce((sum: number, s: any) => sum + s.user_message_count + s.assistant_message_count, 0)
  const totalCost = filteredSessions.reduce((sum: number, s: any) => sum + s.estimated_cost_usd, 0)
  const totalTokens = filteredSessions.reduce((sum: number, s: any) => sum + s.input_tokens + s.output_tokens, 0)
  const netLOC = filteredSessions.reduce((sum: number, s: any) => sum + (s.lines_added - s.lines_removed), 0)

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <MonthPicker value={selectedMonth} onChange={setSelectedMonth} />
      </div>
      <StatsCards
        totalSessions={totalSessions}
        totalMessages={totalMessages}
        totalCost={totalCost}
        totalTokens={totalTokens}
        netLinesOfCode={netLOC}
        prevMonth={efficiency?.prevMonth}
        sparklines={efficiency?.sparklines}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <CostChart sessions={filteredSessions} onDrillDown={drillDownToDate} />
        <HourDistribution hourCounts={filteredHourCounts} />
      </div>
      <ActivityHeatmap
        data={stats.dailyActivity.map((d: any) => ({ date: d.date, count: d.sessionCount }))}
        onDrillDown={drillDownToDate}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <ProjectList projects={filteredProjects} onDrillDown={drillDownToProject} />
        <ModelBreakdown modelUsage={filteredModelUsage} onDrillDown={drillDownToModel} />
      </div>
    </div>
  )
}
