// Main-thread side of the fit worker: one shared worker, results cached by config (LRU), identical
// in-flight requests shared. View settings are not part of ProphetConfig, so they never cause a refit.
import { configKey } from './config'
import type { FitResult, ProphetConfig } from './types'
import type { FitRequest, FitResponse } from './worker'

const CACHE_SIZE = 40

let worker: Worker | undefined
let nextId = 1
const waiting = new Map<number, { resolve: (r: FitResult) => void; reject: (e: Error) => void }>()
const cache = new Map<string, Promise<FitResult>>()

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<FitResponse>) => {
      const w = waiting.get(e.data.id)
      if (!w) return
      waiting.delete(e.data.id)
      if ('error' in e.data) w.reject(new Error(e.data.error))
      else w.resolve(e.data.result)
    }
  }
  return worker
}

/** Fits a config in the worker; repeated configs come from the cache. */
export function fitProphet(config: ProphetConfig): Promise<FitResult> {
  const key = configKey(config)
  const hit = cache.get(key)
  if (hit) {
    cache.delete(key) // move to the most recent end
    cache.set(key, hit)
    return hit
  }
  const promise = new Promise<FitResult>((resolve, reject) => {
    const id = nextId++
    waiting.set(id, { resolve, reject })
    getWorker().postMessage({ id, config } satisfies FitRequest)
  })
  promise.catch(() => cache.delete(key)) // don't cache failures
  cache.set(key, promise)
  while (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value!)
  return promise
}
