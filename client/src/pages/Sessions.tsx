import { useEffect, useState, useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '@/lib/api'
import { useAutoRefresh } from '@/lib/useAutoRefresh'
import SessionTable from '@/components/SessionTable'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Search, Archive, ArchiveRestore, Download, ChevronDown } from 'lucide-react'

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
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [showArchived, setShowArchived] = useState(false)
  const [archivedIds, setArchivedIds] = useState<string[]>([])
  const [archiving, setArchiving] = useState(false)
  const [showExportMenu, setShowExportMenu] = useState(false)

  const loadSessions = useCallback(() => {
    api.sessions().then(all => {
      setAllSessions(all)
      setLoading(false)
    })
  }, [])

  useEffect(() => { loadSessions() }, [loadSessions])
  useAutoRefresh(loadSessions)

  useEffect(() => {
    if (showArchived) {
      api.archivedSessions().then(setArchivedIds)
    }
  }, [showArchived])

  useEffect(() => {
    let filtered = [...allSessions]

    if (searchQuery) {
      const q = searchQuery.toLowerCase()
      filtered = filtered.filter(s =>
        (s.underlying_goal?.toLowerCase().includes(q)) ||
        (s.brief_summary?.toLowerCase().includes(q)) ||
        (s.first_prompt?.toLowerCase().includes(q))
      )
    }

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
  }, [allSessions, projectFilter, modelFilter, outcomeFilter, dateFrom, dateTo, sortField, sortOrder, searchQuery])

  const handleSort = (field: string) => {
    if (field === sortField) setSortOrder(o => o === 'asc' ? 'desc' : 'asc')
    else { setSortField(field); setSortOrder('desc') }
  }

  const handleToggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleSelectAll = () => {
    if (selectedIds.size === sessions.length) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(sessions.map(s => s.session_id)))
    }
  }

  const handleArchive = async () => {
    if (selectedIds.size === 0) return
    setArchiving(true)
    try {
      await api.archiveSessions([...selectedIds])
      setSelectedIds(new Set())
      loadSessions()
    } finally {
      setArchiving(false)
    }
  }

  const handleRestore = async (ids: string[]) => {
    setArchiving(true)
    try {
      await api.restoreSessions(ids)
      api.archivedSessions().then(setArchivedIds)
      loadSessions()
    } finally {
      setArchiving(false)
    }
  }

  const handleExport = (format: 'csv' | 'json') => {
    const params: Record<string, string> = {}
    if (searchQuery) params.q = searchQuery
    if (projectFilter !== '__all__') params.project = projectFilter
    if (outcomeFilter !== '__all__') params.outcome = outcomeFilter
    if (dateFrom) params.from = dateFrom
    if (dateTo) params.to = dateTo
    window.open(api.exportUrl(format, params), '_blank')
    setShowExportMenu(false)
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
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Sessions</h1>
        <div className="flex items-center gap-2">
          {selectedIds.size > 0 && (
            <button
              onClick={handleArchive}
              disabled={archiving}
              className="inline-flex items-center gap-1.5 rounded-md bg-amber-100 px-3 py-1.5 text-sm font-medium text-amber-800 hover:bg-amber-200 disabled:opacity-50"
            >
              <Archive className="h-3.5 w-3.5" />
              Archive {selectedIds.size}
            </button>
          )}
          <button
            onClick={() => setShowArchived(!showArchived)}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium ${showArchived ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground'}`}
          >
            <ArchiveRestore className="h-3.5 w-3.5" />
            Archived
          </button>
          <div className="relative">
            <button
              onClick={() => setShowExportMenu(!showExportMenu)}
              className="inline-flex items-center gap-1.5 rounded-md bg-muted px-3 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
            >
              <Download className="h-3.5 w-3.5" />
              Export
              <ChevronDown className="h-3 w-3" />
            </button>
            {showExportMenu && (
              <div className="absolute right-0 top-full z-10 mt-1 rounded-md border bg-popover p-1 shadow-md">
                <button onClick={() => handleExport('csv')} className="block w-full rounded px-3 py-1.5 text-left text-sm hover:bg-muted">CSV</button>
                <button onClick={() => handleExport('json')} className="block w-full rounded px-3 py-1.5 text-left text-sm hover:bg-muted">JSON</button>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="text"
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
          placeholder="Search goals, summaries, and prompts..."
          className="w-full rounded-md border bg-background py-2 pl-10 pr-3 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
        />
      </div>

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

      {showArchived && (
        <div className="rounded-md border border-amber-200 bg-amber-50 p-4">
          <h3 className="mb-2 text-sm font-medium text-amber-800">Archived Sessions ({archivedIds.length})</h3>
          {archivedIds.length === 0 ? (
            <p className="text-sm text-amber-600">No archived sessions.</p>
          ) : (
            <div className="space-y-1">
              {archivedIds.map(id => (
                <div key={id} className="flex items-center justify-between rounded px-2 py-1 text-sm hover:bg-amber-100">
                  <span className="font-mono text-xs text-amber-700">{id}</span>
                  <button
                    onClick={() => handleRestore([id])}
                    disabled={archiving}
                    className="text-xs font-medium text-amber-800 hover:underline disabled:opacity-50"
                  >
                    Restore
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <SessionTable
        sessions={sessions}
        sortField={sortField}
        sortOrder={sortOrder}
        onSort={handleSort}
        selectedIds={selectedIds}
        onToggleSelect={handleToggleSelect}
        onSelectAll={handleSelectAll}
      />
      <div className="text-sm text-muted-foreground">{sessions.length} sessions</div>
    </div>
  )
}
