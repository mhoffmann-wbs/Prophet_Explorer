import type { ProphetConfig } from './types'

/** Defaults of the original Streamlit app (pages/ts_prophet.py). */
export const DEFAULT_CONFIG: ProphetConfig = {
  validation: true,
  periods: 365,
  growth: 'linear',
  cap: 150,
  seasonalityMode: 'additive',
  yearly: { on: true, fourier: 10 },
  weekly: { on: false, fourier: 5, conditional: false, preseason: false, postseason: false },
  regressor: { on: false, preseason: 0, postseason: 1, priorScale: 10 },
  superBowl: { on: false, lower: 1, upper: 1 },
  draft: { on: false, lower: 1, upper: 2 },
  countryHolidays: null,
  holidaysPriorScale: 10,
  changepointPriorScale: 0.05,
  changepointRange: 0.8,
  seasonalityPriorScale: 10,
}

/** Prophet's default number of potential changepoints. */
export const N_CHANGEPOINTS = 25
/** Prophet's default interval_width. */
export const INTERVAL_WIDTH = 0.8
/** Prophet's default uncertainty_samples. */
export const UNCERTAINTY_SAMPLES = 1000
/** Event-days MAE: validation days within ±EVENT_RADIUS days of a Super Bowl or Draft. */
export const EVENT_RADIUS = 3

/** Stable cache key: the same config always gives the same key, whatever the property order. */
export function configKey(config: ProphetConfig): string {
  const sort = (v: unknown): unknown =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sort((v as Record<string, unknown>)[k])]))
      : v
  return JSON.stringify(sort(config))
}
