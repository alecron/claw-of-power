import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '@/lib/api'
import { useAutoRefresh } from '@/lib/useAutoRefresh'
import SessionTable from '@/components/SessionTable'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

export default function Sessions() {
  const [searchParams] = useSearchParams()
  const [allSessions, setAllSessions] = useState<any[]>([])
  const [sessions, setSessions] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [sortField, setSortField] = useState(searchParams.get('sort') || 'start_time')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>((searchParams.get('order') as 'asc' | 'desc') || 'desc')
  const [projectFilter, setProjectFilter] = useState<string>(searchParams.get('project') || '__all__')
  const [modelFilter, setModelFilter] = useState<string>(searchParams.get('model') || '__all__')
  const [outcomeFilter, setOutcomeFilter] = useState<string>(searchParams.get('outcome') || '__all__')
  const [dateFrom, setDateFrom] = useState<string>(searchParams.get('from') || '')
  const [dateTo, setDateTo] = useState<string>(searchParams.get('to') || '')

  useEffect(() => {
    api.sessions().then(all => {
      setAllSessions(all)
      setSessions(all)
      setLoading(false)
    })
  }, [])

  const reload = () => { api.sessions().then(setAllSessions) }
  useAutoRefresh(reload)

  useEffect(() => {
    let filtered = [...allSessions]
    if (projectFilter !== '__all__') filtered = filtered.filter(s => s.project_path === projectFilter)
    if (modelFilter !== '__all__') filtered = filtered.filter(s => s.model === modelFilter)
    if (outcomeFilter !== '__all__') filtered = filtered.filter(s => s.outcome === outcomeFilter)
    if (dateFrom) filtered = filtered.filter(s => s.start_time >= dateFrom)
    if (dateTo) filtered = filtered.filter(s => s.start_time <= dateTo + 'T23:59:59')

    filtered.sort((a, b) => {
      const aVal = (a as any)[sortField]
      const bVal = (b as any)[sortField]
      const cmp = typeof aVal === 'string' ? aVal.localeCompare(bVal) : ((aVal ?? 0) - (bVal ?? 0))
      return sortOrder === 'asc' ? cmp : -cmp
    })
    setSessions(filtered)
  }, [allSessions, projectFilter, modelFilter, outcomeFilter, dateFrom, dateTo, sortField, sortOrder])

  const handleSort = (field: string) => {
    if (field === sortField) setSortOrder(o => o === 'asc' ? 'desc' : 'asc')
    else { setSortField(field); setSortOrder('desc') }
  }

  const projects = [...new Set(allSessions.map(s => s.project_path))].sort()
  const models = [...new Set(allSessions.map(s => s.model).filter(Boolean))].sort()
  const shortPath = (p: string) => p.split('/').slice(-2).join('/')

  if (loading) return (
    <div className="space-y-4">
      <div className="h-8 w-40 animate-pulse rounded bg-muted" />
      <div className="flex flex-wrap gap-3">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-10 w-44 animate-pulse rounded-md bg-muted" />
        ))}
      </div>
      <div className="space-y-2">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="h-12 animate-pulse rounded bg-muted" />
        ))}
      </div>
    </div>
  )

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Sessions</h1>
      <div className="flex flex-wrap gap-3">
        <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)}
          className="rounded-md border px-3 py-2 text-sm" placeholder="From" />
        <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)}
          className="rounded-md border px-3 py-2 text-sm" placeholder="To" />
        <Select value={projectFilter} onValueChange={setProjectFilter}>
          <SelectTrigger className="w-[200px]"><SelectValue placeholder="All projects" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">All projects</SelectItem>
            {projects.map(p => (<SelectItem key={p} value={p}>{shortPath(p)}</SelectItem>))}
          </SelectContent>
        </Select>
        <Select value={modelFilter} onValueChange={setModelFilter}>
          <SelectTrigger className="w-[180px]"><SelectValue placeholder="All models" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">All models</SelectItem>
            {models.map(m => (<SelectItem key={m} value={m}>{(m as string).replace('claude-', '')}</SelectItem>))}
          </SelectContent>
        </Select>
        <Select value={outcomeFilter} onValueChange={setOutcomeFilter}>
          <SelectTrigger className="w-[180px]"><SelectValue placeholder="All outcomes" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">All outcomes</SelectItem>
            <SelectItem value="fully_achieved">Fully achieved</SelectItem>
            <SelectItem value="mostly_achieved">Mostly achieved</SelectItem>
            <SelectItem value="partially_achieved">Partially achieved</SelectItem>
            <SelectItem value="not_achieved">Not achieved</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <SessionTable sessions={sessions} sortField={sortField} sortOrder={sortOrder} onSort={handleSort} />
      <div className="text-sm text-muted-foreground">{sessions.length} sessions</div>
    </div>
  )
}
