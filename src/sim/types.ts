// Contract between the engine (src/sim) and the UI (src/ui). Grows in M3: ProphetConfig, FitResult, …

/** A daily time series. `day` is days since 1970-01-01 (UTC), so date maths never touches time zones. */
export interface Series {
  /** ISO dates, YYYY-MM-DD. */
  ds: string[]
  day: number[]
  y: number[]
}
