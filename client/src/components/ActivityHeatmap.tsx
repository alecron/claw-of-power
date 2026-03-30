import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

interface DayData { date: string; count: number }

interface ActivityHeatmapProps {
  data: DayData[]
  onDrillDown?: (date: string) => void
}

export default function ActivityHeatmap({ data, onDrillDown }: ActivityHeatmapProps) {
  const maxCount = Math.max(...data.map(d => d.count), 1)

  function getColor(count: number): string {
    if (count === 0) return 'bg-muted'
    const intensity = count / maxCount
    if (intensity > 0.75) return 'bg-emerald-500'
    if (intensity > 0.5) return 'bg-emerald-400'
    if (intensity > 0.25) return 'bg-emerald-300'
    return 'bg-emerald-200'
  }

  const today = new Date()
  const days: DayData[] = []
  const dataMap = new Map(data.map(d => [d.date, d.count]))

  for (let i = 364; i >= 0; i--) {
    const date = new Date(today)
    date.setDate(date.getDate() - i)
    const key = date.toISOString().split('T')[0]
    days.push({ date: key, count: dataMap.get(key) ?? 0 })
  }

  const weeks: DayData[][] = []
  let week: DayData[] = []
  const startDow = new Date(days[0].date).getDay()
  for (let i = 0; i < startDow; i++) week.push({ date: '', count: 0 })
  for (const day of days) {
    week.push(day)
    if (week.length === 7) { weeks.push(week); week = [] }
  }
  if (week.length > 0) weeks.push(week)

  return (
    <Card>
      <CardHeader><CardTitle className="text-sm font-medium text-muted-foreground">Activity</CardTitle></CardHeader>
      <CardContent>
        <div className="flex gap-[3px] overflow-x-auto">
          {weeks.map((w, wi) => (
            <div key={wi} className="flex flex-col gap-[3px]">
              {w.map((d, di) => (
                <div
                  key={di}
                  className={`h-3 w-3 rounded-sm ${d.date ? getColor(d.count) : 'bg-transparent'} ${d.date && d.count > 0 && onDrillDown ? 'cursor-pointer hover:ring-1 hover:ring-primary' : ''}`}
                  title={d.date ? `${d.date}: ${d.count} sessions` : ''}
                  onClick={() => d.date && d.count > 0 && onDrillDown?.(d.date)}
                />
              ))}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
