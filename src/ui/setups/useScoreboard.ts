import { useEffect, useState } from 'react'
import { fitProphet } from '../../sim/client'
import { SETUPS } from '../../sim/setups'
import type { FitResult } from '../../sim/types'

/**
 * Fits every setup in the worker (one after another, about 0.1–0.3 s each) and collects the results as they arrive.
 * `first` is fitted first, so a deep-linked setup shows up without waiting for the others. Repeat visits hit the cache.
 */
export function useScoreboard(first?: string) {
  const [results, setResults] = useState<Record<string, FitResult>>({})
  const [error, setError] = useState<string>()
  // Only the first visit's order matters: later selections are already queued.
  const [firstId] = useState(first)
  useEffect(() => {
    let alive = true
    const order = [...SETUPS].sort((a, b) => Number(b.id === firstId) - Number(a.id === firstId))
    for (const s of order)
      fitProphet(s.config).then(
        (r) => alive && setResults((old) => ({ ...old, [s.id]: r })),
        (e: Error) => alive && setError(`${s.name}: ${e.message}`),
      )
    return () => {
      alive = false
    }
  }, [firstId])
  return { results, error, done: Object.keys(results).length }
}
