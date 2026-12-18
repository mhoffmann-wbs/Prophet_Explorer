import { useEffect, useMemo, useState } from 'react'
import { fitProphet } from '../../sim/client'
import { configKey } from '../../sim/config'
import type { FitResult, ProphetConfig } from '../../sim/types'

/**
 * Fits a list of configs (a parameter sweep) in the worker and returns the results in the same order, undefined
 * until each arrives. A new list starts over; configs fitted before come from the cache.
 */
export function useSweep(configs: ProphetConfig[]): (FitResult | undefined)[] {
  const key = useMemo(() => configs.map(configKey).join('|'), [configs])
  const [state, setState] = useState<{ key: string; results: (FitResult | undefined)[] }>({ key: '', results: [] })
  useEffect(() => {
    let alive = true
    const list = key.split('|').map((k) => JSON.parse(k) as ProphetConfig)
    // Wait a moment, so dragging a slider doesn't queue a sweep for every intermediate value.
    const timer = setTimeout(() => {
      list.forEach((c, i) =>
        fitProphet(c).then((r) => {
          if (!alive) return
          setState((s) => {
            const results = s.key === key ? [...s.results] : new Array(list.length).fill(undefined)
            results[i] = r
            return { key, results }
          })
        }, () => {}),
      )
    }, 400)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [key])
  return state.key === key ? state.results : configs.map(() => undefined)
}
