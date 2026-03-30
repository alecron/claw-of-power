import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { format, parseISO } from 'date-fns'

interface ProjectListProps {
  projects: any[]
  onDrillDown?: (projectPath: string) => void
}

export default function ProjectList({ projects, onDrillDown }: ProjectListProps) {
  const shortPath = (p: string) => p.split('/').slice(-2).join('/')

  return (
    <Card>
      <CardHeader><CardTitle className="text-sm font-medium text-muted-foreground">Top Projects</CardTitle></CardHeader>
      <CardContent>
        <div className="space-y-3">
          {projects.slice(0, 8).map(p => (
            <div
              key={p.path}
              className={`flex items-center justify-between text-sm ${onDrillDown ? 'cursor-pointer rounded px-2 py-1 -mx-2 hover:bg-muted' : ''}`}
              onClick={() => onDrillDown?.(p.path)}
            >
              <div>
                <div className="font-medium">{shortPath(p.path)}</div>
                <div className="text-xs text-muted-foreground">
                  {p.sessionCount} sessions · ${p.totalCost.toFixed(2)} · last {format(parseISO(p.lastActive), 'MMM d')}
                </div>
              </div>
              <div className="text-xs text-muted-foreground">+{p.linesAdded}/-{p.linesRemoved}</div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
