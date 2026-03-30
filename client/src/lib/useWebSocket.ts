import { useEffect, useRef, useState, useCallback } from 'react'

export interface WebSocketMessage {
  type: string
  [key: string]: any
}

export function useWebSocket(url: string) {
  const wsRef = useRef<WebSocket | null>(null)
  const [connected, setConnected] = useState(false)
  const [messages, setMessages] = useState<WebSocketMessage[]>([])

  const send = useCallback((msg: object) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(msg))
    }
  }, [])

  useEffect(() => {
    let reconnectTimeout: number
    let unmounted = false

    function connect() {
      if (unmounted) return
      const ws = new WebSocket(url)
      wsRef.current = ws

      ws.onopen = () => {
        if (!unmounted) setConnected(true)
      }
      ws.onclose = () => {
        if (!unmounted) {
          setConnected(false)
          reconnectTimeout = window.setTimeout(connect, 3000)
        }
      }
      ws.onmessage = (e) => {
        try {
          const msg = JSON.parse(e.data)
          if (!unmounted) setMessages(prev => [...prev, msg])
        } catch { /* ignore malformed */ }
      }
    }

    connect()
    return () => {
      unmounted = true
      wsRef.current?.close()
      clearTimeout(reconnectTimeout)
    }
  }, [url])

  return { connected, messages, send }
}
