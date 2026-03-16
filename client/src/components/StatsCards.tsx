import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Activity, MessageSquare, DollarSign, Cpu, Code2 } from 'lucide-react'

interface StatsCardsProps {
  totalSessions: number
  totalMessages: number
  totalCost: number
  totalTokens: number
  netLinesOfCode: number
}

export default function StatsCards({ totalSessions, totalMessages, totalCost, totalTokens, netLinesOfCode }: StatsCardsProps) {
  const cards = [
    { title: 'Sessions', value: totalSessions.toLocaleString(), icon: Activity },
    { title: 'Messages', value: totalMessages.toLocaleString(), icon: MessageSquare },
    { title: 'Est. Cost', value: `$${totalCost.toFixed(2)}`, icon: DollarSign },
    { title: 'Tokens', value: (totalTokens / 1_000_000).toFixed(1) + 'M', icon: Cpu },
    { title: 'Net LOC', value: netLinesOfCode.toLocaleString(), icon: Code2 },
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
            <div className="text-2xl font-bold">{c.value}</div>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
