const BASE = '/api'

async function fetchJson<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`)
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
}
