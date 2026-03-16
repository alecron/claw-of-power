import { useParams, Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { api } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import ToolUsageChart from '@/components/ToolUsageChart'
import { format, parseISO } from 'date-fns'
import { ArrowLeft, ChevronDown, ChevronUp } from 'lucide-react'

const outcomeBadge: Record<string, string> = {
  fully_achieved: 'bg-emerald-100 text-emerald-800',
  mostly_achieved: 'bg-blue-100 text-blue-800',
  partially_achieved: 'bg-amber-100 text-amber-800',
  not_achieved: 'bg-red-100 text-red-800',
}

export default function SessionDetail() {
  const { id } = useParams()
  const [session, setSession] = useState<any>(null)
  const [transcript, setTranscript] = useState<any[] | null>(null)
  const [showTranscript, setShowTranscript] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (id) api.session(id).then(setSession).finally(() => setLoading(false))
  }, [id])

  useEffect(() => {
    if (showTranscript && id && !transcript) {
      api.transcript(id).then(setTranscript)
    }
  }, [showTranscript, id, transcript])

  if (loading) return <div className="p-6 text-muted-foreground">Loading...</div>
  if (!session) return <div className="p-6 text-destructive">Session not found</div>

  return (
    <div className="space-y-6">
      <Link to="/sessions" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Back to sessions
      </Link>

      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-xl font-bold">{session.underlying_goal ?? session.first_prompt?.slice(0, 100) ?? 'Session'}</h1>
          <p className="text-sm text-muted-foreground">
            {format(parseISO(session.start_time), 'MMM d, yyyy HH:mm')} · {session.duration_minutes}min · {session.project_path.split('/').slice(-2).join('/')}
          </p>
        </div>
        {session.outcome && (
          <Badge variant="outline" className={outcomeBadge[session.outcome] ?? ''}>{session.outcome.replace(/_/g, ' ')}</Badge>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-sm text-muted-foreground">Metrics</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between"><span>Model</span><span className="font-mono">{session.model ?? '\u2014'}</span></div>
            <div className="flex justify-between"><span>Input tokens</span><span>{session.input_tokens.toLocaleString()}</span></div>
            <div className="flex justify-between"><span>Output tokens</span><span>{session.output_tokens.toLocaleString()}</span></div>
            <div className="flex justify-between"><span>Est. cost</span><span className="font-bold">${session.estimated_cost_usd.toFixed(2)}</span></div>
            <Separator />
            <div className="flex justify-between"><span>Messages</span><span>{session.user_message_count + session.assistant_message_count}</span></div>
            <div className="flex justify-between"><span>Lines changed</span><span><span className="text-emerald-600">+{session.lines_added}</span> / <span className="text-red-600">-{session.lines_removed}</span></span></div>
            <div className="flex justify-between"><span>Files modified</span><span>{session.files_modified}</span></div>
            <div className="flex justify-between"><span>Git commits</span><span>{session.git_commits}</span></div>
            {session.tool_errors > 0 && <div className="flex justify-between text-amber-600"><span>Tool errors</span><span>{session.tool_errors}</span></div>}
            <Separator />
            <h4 className="font-medium text-muted-foreground">Tool Usage</h4>
            <ToolUsageChart toolCounts={session.tool_counts} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-sm text-muted-foreground">Insights</CardTitle></CardHeader>
          <CardContent className="space-y-4 text-sm">
            {session.brief_summary ? <p>{session.brief_summary}</p>
             : session.summary ? <p>{session.summary}</p>
             : <p className="text-muted-foreground">No insights available for this session.</p>}

            {session.user_satisfaction_counts && (
              <div>
                <span className="text-muted-foreground">Satisfaction:</span>
                <div className="mt-1 flex flex-wrap gap-1">
                  {Object.entries(session.user_satisfaction_counts).map(([level, count]) => (
                    <Badge key={level} variant="secondary" className="text-xs">{level}: {count as number}</Badge>
                  ))}
                </div>
              </div>
            )}
            {session.claude_helpfulness && (
              <div><span className="text-muted-foreground">Helpfulness:</span> {session.claude_helpfulness}</div>
            )}
            {session.session_type && (
              <div><span className="text-muted-foreground">Type:</span> {session.session_type}</div>
            )}
            {session.friction_detail && (
              <div>
                <span className="text-muted-foreground">Friction:</span>
                <p className="mt-1 text-amber-700">{session.friction_detail}</p>
              </div>
            )}
            {session.languages && Object.keys(session.languages).length > 0 && (
              <div>
                <span className="text-muted-foreground">Languages:</span>
                <div className="mt-1 flex flex-wrap gap-1">
                  {Object.entries(session.languages).map(([lang, count]) => (
                    <Badge key={lang} variant="secondary" className="text-xs">{lang}: {count as number}</Badge>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="cursor-pointer" onClick={() => setShowTranscript(!showTranscript)}>
          <CardTitle className="flex items-center justify-between text-sm text-muted-foreground">
            Transcript
            {showTranscript ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </CardTitle>
        </CardHeader>
        {showTranscript && (
          <CardContent>
            {transcript === null ? <p className="text-muted-foreground">Loading transcript...</p>
             : transcript.length === 0 ? <p className="text-muted-foreground">No transcript available.</p>
             : (
              <div className="space-y-3 max-h-[600px] overflow-y-auto">
                {transcript.map((msg, i) => (
                  <div key={i} className={`rounded-md p-3 text-sm ${msg.role === 'user' ? 'bg-muted' : 'bg-primary/5'}`}>
                    <div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">
                      <span className="font-medium">{msg.role === 'user' ? 'You' : 'Claude'}</span>
                      {msg.timestamp && <span>{format(parseISO(msg.timestamp), 'HH:mm:ss')}</span>}
                      {msg.tools && msg.tools.length > 0 && <span>tools: {msg.tools.join(', ')}</span>}
                    </div>
                    <pre className="whitespace-pre-wrap font-sans">{msg.content.slice(0, 2000)}{msg.content.length > 2000 ? '...' : ''}</pre>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        )}
      </Card>
    </div>
  )
}
