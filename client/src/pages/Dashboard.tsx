import { useEffect, useState } from 'react'
import { api } from '@/lib/api'
import { useAutoRefresh } from '@/lib/useAutoRefresh'
import StatsCards from '@/components/StatsCards'
import ActivityHeatmap from '@/components/ActivityHeatmap'
import CostChart from '@/components/CostChart'
import HourDistribution from '@/components/HourDistribution'
import ModelBreakdown from '@/components/ModelBreakdown'
import ProjectList from '@/components/ProjectList'

export default function Dashboard() {
  const [stats, setStats] = useState<any>(null)
  const [sessions, setSessions] = useState<any[]>([])
  const [projects, setProjects] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([api.stats(), api.sessions(), api.projects()])
      .then(([s, sess, proj]) => { setStats(s); setSessions(sess); setProjects(proj) })
      .finally(() => setLoading(false))
  }, [])

  const reload = () => {
    Promise.all([api.stats(), api.sessions(), api.projects()])
      .then(([s, sess, proj]) => { setStats(s); setSessions(sess); setProjects(proj) })
  }
  useAutoRefresh(reload)

  if (loading) return <div className="p-6 text-muted-foreground">Loading...</div>
  if (!stats) return <div className="p-6 text-destructive">Failed to load data</div>

  const totalTokens = Object.values(stats.modelUsage as Record<string, any>)
    .reduce((sum: number, m: any) => sum + m.inputTokens + m.outputTokens, 0)
  const netLOC = sessions.reduce((sum, s) => sum + (s.lines_added - s.lines_removed), 0)

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Dashboard</h1>
      <StatsCards
        totalSessions={stats.totalSessions}
        totalMessages={stats.totalMessages}
        totalCost={stats.totalEstimatedCost}
        totalTokens={totalTokens}
        netLinesOfCode={netLOC}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <CostChart sessions={sessions} />
        <HourDistribution hourCounts={stats.hourCounts} />
      </div>
      <ActivityHeatmap
        data={stats.dailyActivity.map((d: any) => ({ date: d.date, count: d.sessionCount }))}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <ProjectList projects={projects} />
        <ModelBreakdown modelUsage={stats.modelUsage} />
      </div>
    </div>
  )
}
