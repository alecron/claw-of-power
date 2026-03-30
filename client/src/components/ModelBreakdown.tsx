import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts'

const COLORS = ['hsl(220, 70%, 55%)', 'hsl(160, 60%, 45%)', 'hsl(30, 80%, 55%)', 'hsl(280, 60%, 55%)', 'hsl(0, 70%, 55%)']

interface ModelBreakdownProps {
  modelUsage: Record<string, { inputTokens: number; outputTokens: number }>
  onDrillDown?: (model: string) => void
}

export default function ModelBreakdown({ modelUsage, onDrillDown }: ModelBreakdownProps) {
  const data = Object.entries(modelUsage).map(([model, usage]) => ({
    name: model.replace('claude-', '').replace(/-\d{8}$/, ''),
    fullModel: model,
    tokens: usage.inputTokens + usage.outputTokens,
  }))

  const handleClick = (_: any, index: number) => {
    if (onDrillDown && data[index]) {
      onDrillDown(data[index].fullModel)
    }
  }

  return (
    <Card>
      <CardHeader><CardTitle className="text-sm font-medium text-muted-foreground">Model Usage</CardTitle></CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={200}>
          <PieChart>
            <Pie data={data} dataKey="tokens" nameKey="name" cx="50%" cy="50%" innerRadius={50} outerRadius={80}
              onClick={handleClick} className={onDrillDown ? 'cursor-pointer' : ''}>
              {data.map((_, i) => (<Cell key={i} fill={COLORS[i % COLORS.length]} />))}
            </Pie>
            <Tooltip formatter={(v) => `${(Number(v) / 1_000_000).toFixed(1)}M tokens`} />
          </PieChart>
        </ResponsiveContainer>
        <div className="mt-2 flex flex-wrap justify-center gap-3">
          {data.map((d, i) => (
            <div
              key={d.name}
              className={`flex items-center gap-1.5 text-xs ${onDrillDown ? 'cursor-pointer hover:underline' : ''}`}
              onClick={() => onDrillDown?.(d.fullModel)}
            >
              <div className="h-2.5 w-2.5 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
              {d.name}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
