const BASE = '/api'

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, init)
  if (!res.ok) throw new Error(`API error: ${res.status}`)
  return res.json()
}

export const api = {
  stats: () => fetchJson<any>('/stats'),
  sessions: (params?: Record<string, string>) => {
    const qs = params ? '?' + new URLSearchParams(params).toString() : ''
    return fetchJson<any[]>(`/sessions${qs}`)
  },
  session: (id: string) => fetchJson<any>(`/session/${id}`),
  transcript: (id: string) => fetchJson<any[]>(`/session/${id}/transcript`),
  projects: () => fetchJson<any[]>('/projects'),
  archiveSessions: (ids: string[]) =>
    fetchJson<{ results: { id: string; status: string }[] }>('/sessions/archive', {
      method: 'POST',
      body: JSON.stringify({ sessionIds: ids }),
      headers: { 'Content-Type': 'application/json' },
    }),
  restoreSessions: (ids: string[]) =>
    fetchJson<{ results: { id: string; status: string }[] }>('/sessions/restore', {
      method: 'POST',
      body: JSON.stringify({ sessionIds: ids }),
      headers: { 'Content-Type': 'application/json' },
    }),
  archivedSessions: () => fetchJson<string[]>('/sessions/archived'),
  exportUrl: (format: 'csv' | 'json', params?: Record<string, string>) => {
    const qs = new URLSearchParams({ format, ...params }).toString()
    return `${BASE}/sessions/export?${qs}`
  },
  coachStart: (request: { type: string; projectPath?: string; customPrompt?: string; timeRange?: string }) =>
    fetchJson('/coach/start', {
      method: 'POST',
      body: JSON.stringify(request),
      headers: { 'Content-Type': 'application/json' },
    }),
  coachStop: () => fetchJson('/coach/stop', { method: 'POST' }),
}
