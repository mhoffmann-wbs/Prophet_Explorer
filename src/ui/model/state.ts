import { useEffect, useRef, useState } from 'react'
import { fitProphet } from '../../sim/client'
import { DEFAULT_CONFIG } from '../../sim/config'
import type { FitResult, ProphetConfig } from '../../sim/types'

/** localStorage-backed state; falls back to the initial value when storage is unavailable or the stored value is stale. */
export function useStored<T>(key: string, initial: T, valid: (v: unknown) => boolean = () => true): [T, (v: T | ((old: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key)
      if (raw) {
        const parsed: unknown = JSON.parse(raw)
        if (valid(parsed)) return parsed as T
      }
    } catch {
      /* storage unavailable or corrupt */
    }
    return initial
  })
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      /* storage unavailable */
    }
  }, [key, value])
  return [value, setValue]
}

/** A stored config is only reused if it has exactly the current shape (otherwise an old version would break the fit). */
export function isConfig(v: unknown): v is ProphetConfig {
  const sameShape = (a: unknown, b: unknown): boolean =>
    typeof a === typeof b &&
    (typeof b !== 'object' || b === null || a === null ? true : Object.keys(b).every((k) => k in (a as object) && sameShape((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k])))
  // countryHolidays is null by default and a string when set.
  if (!v || typeof v !== 'object') return false
  const c = v as Record<string, unknown>
  return sameShape({ ...c, countryHolidays: null }, DEFAULT_CONFIG) && (c.countryHolidays === null || typeof c.countryHolidays === 'string')
}

/** Where the model workspace keeps its config. */
export const CONFIG_STORAGE_KEY = 'prophet-explorer:config'

/** The model workspace's current config (undefined if none is stored yet or storage is unavailable). */
export function loadModelConfig(): ProphetConfig | undefined {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(CONFIG_STORAGE_KEY) ?? 'null')
    return isConfig(parsed) ? parsed : undefined
  } catch {
    return undefined
  }
}

/** Opens the model workspace with this config (used by the setups page). */
export function openInModel(config: ProphetConfig) {
  try {
    localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config))
  } catch {
    /* storage unavailable: the workspace opens with its last config */
  }
  window.location.hash = '/model'
}

const FIT_DELAY_MS = 180

/**
 * Fits `config` in the worker. Rapid changes (slider drags) are debounced, the latest config wins, and the previous
 * result stays on screen while the next one is computed.
 */
export function useFit(config: ProphetConfig): { result?: FitResult; pending: boolean; error?: string } {
  // `done` is the config the shown result (or error) belongs to; anything else is still being fitted.
  const [state, setState] = useState<{ result?: FitResult; error?: string; done?: ProphetConfig }>({})
  const latest = useRef(config)
  useEffect(() => {
    latest.current = config
    const timer = setTimeout(() => {
      fitProphet(config).then(
        (result) => latest.current === config && setState({ result, done: config }),
        (e: Error) => latest.current === config && setState((s) => ({ result: s.result, error: e.message, done: config })),
      )
    }, FIT_DELAY_MS)
    return () => clearTimeout(timer)
  }, [config])
  return { result: state.result, error: state.error, pending: state.done !== config }
}
