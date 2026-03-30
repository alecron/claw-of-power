import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Activity, MessageSquare, DollarSign, Cpu, Code2, TrendingUp, TrendingDown } from 'lucide-react'
import { AreaChart, Area, ResponsiveContainer } from 'recharts'

interface SparklineData {
  values: number[]
}

interface CardData {
  title: string
  value: string
  icon: typeof Activity
  delta?: number | null
  sparkline?: SparklineData
}

interface StatsCardsProps {
  totalSessions: number
  totalMessages: number
  totalCost: number
  totalTokens: number
  netLinesOfCode: number
  prevMonth?: {
    totalSessions: number
    totalMessages: number
    totalCost: number
    totalTokens: number
    netLOC: number
  } | null
  sparklines?: {
    sessions: number[]
    cost: number[]
    tokens: number[]
    messages: number[]
    loc: number[]
  }
}

function computeDelta(current: number, previous: number): number | null {
  if (previous === 0) return null
  return ((current - previous) / previous) * 100
}

function Sparkline({ values }: SparklineData) {
  const data = values.map((v, i) => ({ i, v }))
  return (
    <ResponsiveContainer width={60} height={24}>
      <AreaChart data={data} margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
        <Area type="monotone" dataKey="v" stroke="hsl(var(--primary))" fill="hsl(var(--primary) / 0.1)" strokeWidth={1.5} dot={false} />
      </AreaChart>
    </ResponsiveContainer>
  )
}

function DeltaBadge({ delta }: { delta: number | null }) {
  if (delta === null) return null
  const isPositive = delta >= 0
  const Icon = isPositive ? TrendingUp : TrendingDown
  const color = isPositive ? 'text-emerald-500' : 'text-red-500'
  return (
    <span className={`flex items-center gap-0.5 text-xs ${color}`}>
      <Icon className="h-3 w-3" />
      {Math.abs(delta).toFixed(0)}%
    </span>
  )
}

export default function StatsCards({ totalSessions, totalMessages, totalCost, totalTokens, netLinesOfCode, prevMonth, sparklines }: StatsCardsProps) {
  const cards: CardData[] = [
    {
      title: 'Sessions',
      value: totalSessions.toLocaleString(),
      icon: Activity,
      delta: prevMonth ? computeDelta(totalSessions, prevMonth.totalSessions) : null,
      sparkline: sparklines ? { values: sparklines.sessions } : undefined,
    },
    {
      title: 'Messages',
      value: totalMessages.toLocaleString(),
      icon: MessageSquare,
      delta: prevMonth ? computeDelta(totalMessages, prevMonth.totalMessages) : null,
      sparkline: sparklines ? { values: sparklines.messages } : undefined,
    },
    {
      title: 'Est. Cost',
      value: `$${totalCost.toFixed(2)}`,
      icon: DollarSign,
      delta: prevMonth ? computeDelta(totalCost, prevMonth.totalCost) : null,
      sparkline: sparklines ? { values: sparklines.cost } : undefined,
    },
    {
      title: 'Tokens',
      value: (totalTokens / 1_000_000).toFixed(1) + 'M',
      icon: Cpu,
      delta: prevMonth ? computeDelta(totalTokens, prevMonth.totalTokens) : null,
      sparkline: sparklines ? { values: sparklines.tokens } : undefined,
    },
    {
      title: 'Net LOC',
      value: netLinesOfCode.toLocaleString(),
      icon: Code2,
      delta: prevMonth ? computeDelta(netLinesOfCode, prevMonth.netLOC) : null,
      sparkline: sparklines ? { values: sparklines.loc } : undefined,
    },
  ]

  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
      {cards.map(c => (
        <Card key={c.title}>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">{c.title}</CardTitle>
            <c.icon className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="flex items-end justify-between">
              <div>
                <div className="text-2xl font-bold">{c.value}</div>
                <DeltaBadge delta={c.delta ?? null} />
              </div>
              {c.sparkline && <Sparkline values={c.sparkline.values} />}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
