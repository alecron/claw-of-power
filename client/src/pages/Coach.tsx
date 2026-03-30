import { useState, useEffect, useRef, useCallback } from 'react'
import { useWebSocket, type WebSocketMessage } from '@/lib/useWebSocket'
import { api } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Brain,
  DollarSign,
  FolderOpen,
  MessageSquare,
  Loader2,
  Square,
  Clock,
  Send,
  ChevronDown,
  ChevronUp,
} from 'lucide-react'

type TimeRange = 'week' | 'month' | 'all'

interface AnalysisEntry {
  id: number
  type: string
  timeRange: TimeRange
  projectPath?: string
  content: string
  timestamp: Date
}

function renderMarkdown(text: string): string {
  let html = text
    // Code blocks
    .replace(/```(\w*)\n([\s\S]*?)```/g, '<pre class="my-2 rounded-md bg-muted p-3 overflow-x-auto text-xs"><code>$2</code></pre>')
    // Headers
    .replace(/^### (.+)$/gm, '<h3 class="mt-4 mb-2 text-base font-semibold">$1</h3>')
    .replace(/^## (.+)$/gm, '<h2 class="mt-5 mb-2 text-lg font-semibold">$1</h2>')
    .replace(/^# (.+)$/gm, '<h1 class="mt-6 mb-3 text-xl font-bold">$1</h1>')
    // Bold
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    // Italic
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    // Inline code
    .replace(/`([^`]+)`/g, '<code class="rounded bg-muted px-1 py-0.5 text-xs">$1</code>')
    // Unordered lists
    .replace(/^- (.+)$/gm, '<li class="ml-4 list-disc">$1</li>')
    // Ordered lists
    .replace(/^(\d+)\. (.+)$/gm, '<li class="ml-4 list-decimal">$1. $2</li>')
    // Line breaks (preserve paragraph structure)
    .replace(/\n\n/g, '<br/><br/>')
    .replace(/\n/g, '\n')

  return html
}

export default function Coach() {
  const wsUrl = `ws://${window.location.hostname}:${window.location.port || '3333'}/ws`
  const { connected, messages } = useWebSocket(wsUrl)

  const [running, setRunning] = useState(false)
  const [currentContent, setCurrentContent] = useState('')
  const [timeRange, setTimeRange] = useState<TimeRange>('month')
  const [customPrompt, setCustomPrompt] = useState('')
  const [projects, setProjects] = useState<Array<{ path: string }>>([])
  const [selectedProject, setSelectedProject] = useState('')
  const [history, setHistory] = useState<AnalysisEntry[]>([])
  const [expandedHistoryId, setExpandedHistoryId] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [currentType, setCurrentType] = useState<string>('')

  const contentRef = useRef<HTMLDivElement>(null)
  const nextId = useRef(1)

  // Fetch projects on mount
  useEffect(() => {
    api.projects().then(p => setProjects(p)).catch(() => {})
  }, [])

  // Process WebSocket messages
  useEffect(() => {
    if (messages.length === 0) return
    const latest = messages[messages.length - 1] as WebSocketMessage

    switch (latest.type) {
      case 'coach_started':
        setRunning(true)
        setCurrentContent('')
        setError(null)
        break
      case 'coach_chunk':
        setCurrentContent(prev => prev + latest.content)
        break
      case 'coach_done':
        setRunning(false)
        setCurrentContent(prev => {
          if (prev) {
            setHistory(h => [{
              id: nextId.current++,
              type: currentType,
              timeRange,
              content: prev,
              timestamp: new Date(),
            }, ...h])
          }
          return prev
        })
        break
      case 'coach_error':
        setRunning(false)
        setError(latest.error)
        break
    }
  }, [messages, timeRange, currentType])

  // Auto-scroll as content streams
  useEffect(() => {
    if (contentRef.current) {
      contentRef.current.scrollTop = contentRef.current.scrollHeight
    }
  }, [currentContent])

  const startAnalysis = useCallback(async (type: string, projectPath?: string, custom?: string) => {
    setError(null)
    setCurrentType(type)
    try {
      await api.coachStart({
        type,
        projectPath,
        customPrompt: custom,
        timeRange,
      })
    } catch {
      setError('Failed to start coach. Make sure the claude CLI is available in PATH.')
    }
  }, [timeRange])

  const stopCoach = useCallback(async () => {
    try {
      await api.coachStop()
      setRunning(false)
    } catch { /* ignore */ }
  }, [])

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!customPrompt.trim()) return
    startAnalysis('custom', undefined, customPrompt.trim())
    setCustomPrompt('')
  }

  const timeRangeLabel: Record<TimeRange, string> = {
    week: 'Last Week',
    month: 'Last Month',
    all: 'All Time',
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold">AI Coach</h1>
          {running && (
            <Badge variant="default" className="gap-1">
              <Loader2 className="h-3 w-3 animate-spin" />
              Analyzing...
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">Time range:</span>
          {(['week', 'month', 'all'] as TimeRange[]).map(tr => (
            <Button
              key={tr}
              variant={timeRange === tr ? 'default' : 'outline'}
              size="sm"
              onClick={() => setTimeRange(tr)}
              disabled={running}
            >
              <Clock className="mr-1 h-3 w-3" />
              {timeRangeLabel[tr]}
            </Button>
          ))}
        </div>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card
          className="cursor-pointer transition-colors hover:bg-muted/50"
          onClick={() => !running && startAnalysis('analyze_usage')}
        >
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Brain className="h-4 w-4 text-violet-500" />
              Analyze My Usage
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              Productivity patterns, anti-patterns, feature recommendations, and actionable tips
            </p>
          </CardContent>
        </Card>

        <Card
          className="cursor-pointer transition-colors hover:bg-muted/50"
          onClick={() => !running && startAnalysis('cost_optimization')}
        >
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <DollarSign className="h-4 w-4 text-emerald-500" />
              Cost Optimization
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              Spending breakdown, waste identification, model selection, and savings plan
            </p>
          </CardContent>
        </Card>

        <Card className="space-y-2">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <FolderOpen className="h-4 w-4 text-amber-500" />
              Analyze Project
            </CardTitle>
          </CardHeader>
          <CardContent className="flex gap-2">
            <select
              className="flex-1 rounded-md border bg-background px-2 py-1.5 text-xs"
              value={selectedProject}
              onChange={e => setSelectedProject(e.target.value)}
              disabled={running}
            >
              <option value="">Select project...</option>
              {projects.map(p => (
                <option key={p.path} value={p.path}>
                  {p.path.split('/').slice(-2).join('/')}
                </option>
              ))}
            </select>
            <Button
              size="sm"
              variant="outline"
              disabled={!selectedProject || running}
              onClick={() => startAnalysis('analyze_project', selectedProject)}
            >
              Go
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Custom Prompt */}
      <form onSubmit={handleCustomSubmit} className="flex gap-2">
        <div className="relative flex-1">
          <MessageSquare className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            className="h-10 w-full rounded-md border bg-background pl-9 pr-4 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            placeholder="Ask anything about your Claude Code usage..."
            value={customPrompt}
            onChange={e => setCustomPrompt(e.target.value)}
            disabled={running}
          />
        </div>
        {running ? (
          <Button type="button" variant="destructive" size="default" onClick={stopCoach}>
            <Square className="mr-1 h-4 w-4" />
            Stop
          </Button>
        ) : (
          <Button type="submit" disabled={!customPrompt.trim()}>
            <Send className="mr-1 h-4 w-4" />
            Ask
          </Button>
        )}
      </form>

      {/* Error */}
      {error && (
        <Card className="border-destructive">
          <CardContent className="py-4 text-sm text-destructive">
            {error}
          </CardContent>
        </Card>
      )}

      {/* Streaming Response */}
      {(running || currentContent) && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Brain className="h-4 w-4" />
              {running ? 'Coach is thinking...' : 'Latest Analysis'}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div
              ref={contentRef}
              className="max-h-[60vh] overflow-y-auto rounded-md border bg-muted/30 p-4 text-sm leading-relaxed"
              dangerouslySetInnerHTML={{ __html: renderMarkdown(currentContent) }}
            />
          </CardContent>
        </Card>
      )}

      {/* History */}
      {history.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-lg font-semibold">Previous Analyses</h2>
          {history.map(entry => {
            const isExpanded = expandedHistoryId === entry.id
            return (
              <Card key={entry.id}>
                <CardHeader
                  className="cursor-pointer py-3"
                  onClick={() => setExpandedHistoryId(isExpanded ? null : entry.id)}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-sm">
                      <Badge variant="outline" className="text-xs">
                        {entry.type.replace('_', ' ')}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        {timeRangeLabel[entry.timeRange]} &middot; {entry.timestamp.toLocaleTimeString()}
                      </span>
                    </div>
                    {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  </div>
                </CardHeader>
                {isExpanded && (
                  <CardContent>
                    <div
                      className="max-h-[50vh] overflow-y-auto rounded-md border bg-muted/30 p-4 text-sm leading-relaxed"
                      dangerouslySetInnerHTML={{ __html: renderMarkdown(entry.content) }}
                    />
                  </CardContent>
                )}
              </Card>
            )
          })}
        </div>
      )}

      {/* Empty state */}
      {!running && !currentContent && history.length === 0 && (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Brain className="mb-4 h-12 w-12 text-muted-foreground/30" />
            <p className="text-lg font-medium text-muted-foreground">Your AI Coach</p>
            <p className="mt-1 max-w-md text-sm text-muted-foreground/70">
              Get personalized insights about your Claude Code usage. Choose a quick action above
              or ask a custom question to get started.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
