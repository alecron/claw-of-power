import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import { format, parseISO } from 'date-fns'

interface CostChartProps {
  sessions: Array<{ start_time: string; estimated_cost_usd: number }>
  onDrillDown?: (date: string) => void
}

export default function CostChart({ sessions, onDrillDown }: CostChartProps) {
  const dailyCost = new Map<string, number>()
  for (const s of sessions) {
    const day = s.start_time.split('T')[0]
    dailyCost.set(day, (dailyCost.get(day) ?? 0) + s.estimated_cost_usd)
  }

  const data = Array.from(dailyCost.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, cost]) => ({ date, cost: Number(cost.toFixed(2)) }))

  const handleClick = (state: any) => {
    if (state?.activePayload?.[0]?.payload?.date && onDrillDown) {
      onDrillDown(state.activePayload[0].payload.date)
    }
  }

  return (
    <Card>
      <CardHeader><CardTitle className="text-sm font-medium text-muted-foreground">Daily Cost</CardTitle></CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={200}>
          <AreaChart data={data} onClick={handleClick} className={onDrillDown ? 'cursor-pointer' : ''}>
            <XAxis dataKey="date" tickFormatter={v => format(parseISO(v), 'MMM d')} tick={{ fontSize: 11 }} />
            <YAxis tickFormatter={v => `$${v}`} tick={{ fontSize: 11 }} width={50} />
            <Tooltip formatter={(v) => [`$${Number(v).toFixed(2)}`, 'Cost']} labelFormatter={l => format(parseISO(l as string), 'MMM d, yyyy')} />
            <Area type="monotone" dataKey="cost" stroke="hsl(var(--primary))" fill="hsl(var(--primary) / 0.1)" />
          </AreaChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  )
}
