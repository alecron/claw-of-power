import { useEffect, useRef } from 'react'

export function useAutoRefresh(callback: () => void, intervalMs = 60_000) {
  const savedCallback = useRef(callback)
  savedCallback.current = callback

  useEffect(() => {
    const id = setInterval(() => savedCallback.current(), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])
}
