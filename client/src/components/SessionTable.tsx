import { useNavigate } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { format, parseISO } from 'date-fns'

interface SessionTableProps {
  sessions: any[]
  sortField: string
  sortOrder: 'asc' | 'desc'
  onSort: (field: string) => void
  selectedIds?: Set<string>
  onToggleSelect?: (id: string) => void
  onSelectAll?: () => void
}

const outcomeBadge: Record<string, string> = {
  fully_achieved: 'bg-emerald-100 text-emerald-800',
  mostly_achieved: 'bg-blue-100 text-blue-800',
  partially_achieved: 'bg-amber-100 text-amber-800',
  not_achieved: 'bg-red-100 text-red-800',
}

export default function SessionTable({ sessions, sortField, sortOrder, onSort, selectedIds, onToggleSelect, onSelectAll }: SessionTableProps) {
  const navigate = useNavigate()
  const selectable = selectedIds !== undefined && onToggleSelect !== undefined

  const headers = [
    { key: 'start_time', label: 'Date' },
    { key: 'project_path', label: 'Project' },
    { key: 'duration_minutes', label: 'Duration' },
    { key: 'model', label: 'Model' },
    { key: 'input_tokens', label: 'Tokens' },
    { key: 'estimated_cost_usd', label: 'Cost' },
    { key: 'outcome', label: 'Outcome' },
    { key: 'underlying_goal', label: 'Goal' },
  ]

  const shortPath = (p: string) => p.split('/').slice(-2).join('/')

  return (
    <div className="overflow-x-auto rounded-md border">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b bg-muted/50">
            {selectable && (
              <th className="w-10 px-3 py-2">
                <input
                  type="checkbox"
                  checked={sessions.length > 0 && selectedIds.size === sessions.length}
                  onChange={onSelectAll}
                  className="rounded"
                />
              </th>
            )}
            {headers.map(h => (
              <th key={h.key} className="cursor-pointer px-3 py-2 text-left font-medium text-muted-foreground hover:text-foreground"
                onClick={() => onSort(h.key)}>
                {h.label} {sortField === h.key ? (sortOrder === 'asc' ? '\u2191' : '\u2193') : ''}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sessions.map(s => (
            <tr key={s.session_id} className="cursor-pointer border-b hover:bg-muted/30"
              onClick={() => navigate(`/session/${s.session_id}`)}>
              {selectable && (
                <td className="px-3 py-2" onClick={e => e.stopPropagation()}>
                  <input
                    type="checkbox"
                    checked={selectedIds.has(s.session_id)}
                    onChange={() => onToggleSelect(s.session_id)}
                    className="rounded"
                  />
                </td>
              )}
              <td className="px-3 py-2">{format(parseISO(s.start_time), 'MMM d, HH:mm')}</td>
              <td className="px-3 py-2 font-mono text-xs">{shortPath(s.project_path)}</td>
              <td className="px-3 py-2">{s.duration_minutes}m</td>
              <td className="px-3 py-2 font-mono text-xs">{s.model?.replace('claude-', '').replace(/-\d{8}$/, '') ?? '\u2014'}</td>
              <td className="px-3 py-2">{((s.input_tokens + s.output_tokens) / 1000).toFixed(0)}k</td>
              <td className="px-3 py-2">${s.estimated_cost_usd.toFixed(2)}</td>
              <td className="px-3 py-2">
                {s.outcome ? (
                  <Badge variant="outline" className={outcomeBadge[s.outcome] ?? ''}>{s.outcome.replace(/_/g, ' ')}</Badge>
                ) : '\u2014'}
              </td>
              <td className="max-w-[200px] truncate px-3 py-2 text-muted-foreground">
                {s.underlying_goal ?? s.first_prompt?.slice(0, 80) ?? '\u2014'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
