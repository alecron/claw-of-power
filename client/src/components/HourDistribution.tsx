import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'

interface HourDistributionProps {
  hourCounts: Record<string, number>
}

export default function HourDistribution({ hourCounts }: HourDistributionProps) {
  const data = Array.from({ length: 24 }, (_, i) => ({
    hour: `${i}:00`,
    count: hourCounts[String(i)] ?? 0,
  }))

  return (
    <Card>
      <CardHeader><CardTitle className="text-sm font-medium text-muted-foreground">Activity by Hour</CardTitle></CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={data}>
            <XAxis dataKey="hour" tick={{ fontSize: 10 }} interval={2} />
            <YAxis tick={{ fontSize: 11 }} width={30} />
            <Tooltip />
            <Bar dataKey="count" fill="hsl(var(--primary))" radius={[2, 2, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  )
}
