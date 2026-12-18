// Runs Prophet fits off the main thread. Messages: { id, config } → { id, result } | { id, error }.
import { runProphet } from './prophet'
import type { FitResult, ProphetConfig } from './types'

export type FitRequest = { id: number; config: ProphetConfig }
export type FitResponse = { id: number; result: FitResult } | { id: number; error: string }

const ctx = self as unknown as { onmessage: (e: MessageEvent<FitRequest>) => void; postMessage: (m: FitResponse) => void }

ctx.onmessage = (e) => {
  const { id, config } = e.data
  try {
    ctx.postMessage({ id, result: runProphet(config) })
  } catch (err) {
    ctx.postMessage({ id, error: err instanceof Error ? err.message : String(err) })
  }
}
