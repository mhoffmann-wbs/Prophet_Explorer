// Contract between the engine (src/sim) and the UI (src/ui).

/** A daily time series. `day` is days since 1970-01-01 (UTC), so date maths never touches time zones. */
export interface Series {
  /** ISO dates, YYYY-MM-DD. */
  ds: string[]
  day: number[]
  y: number[]
}

export type Growth = 'linear' | 'logistic'
export type SeasonalityMode = 'additive' | 'multiplicative'
export const COUNTRIES = ['US', 'CA', 'GB', 'DE', 'FR', 'JP', 'AU'] as const
export type Country = (typeof COUNTRIES)[number]

/** Holiday window: the effect may start `lower` days before and last until `upper` days after the date. */
export interface EventConfig {
  on: boolean
  lower: number
  upper: number
}

/**
 * Everything that changes the fitted model. View settings (display window, zoom) live in the UI, never here,
 * so changing them never refits. Same shape as the `config` in scripts/export_reference.py fixtures.
 */
export interface ProphetConfig {
  /** true: hold back the last `periods` days and score the forecast on them. false: forecast `periods` days ahead. */
  validation: boolean
  periods: number
  growth: Growth
  /** Logistic growth only: saturation level (the floor is 0). */
  cap: number
  seasonalityMode: SeasonalityMode
  yearly: { on: boolean; fourier: number }
  weekly: {
    on: boolean
    fourier: number
    /** Separate weekly patterns per NFL phase: in-season and off-season (fixed Fourier order 3). */
    conditional: boolean
    /** Conditional only: own weekly pattern for the preseason. */
    preseason: boolean
    /** Conditional only: own weekly pattern for the postseason (in-season then means regular season only). */
    postseason: boolean
  }
  /** NFL season regressor: 1 in the regular season, `postseason` / `preseason` in those phases, else 0. */
  regressor: { on: boolean; preseason: number; postseason: number; priorScale: number }
  superBowl: EventConfig
  draft: EventConfig
  countryHolidays: Country | null
  holidaysPriorScale: number
  /** Trend flexibility (tau of the Laplace prior on the changepoint deltas). */
  changepointPriorScale: number
  /** Share of the training history in which the 25 potential changepoints are placed. */
  changepointRange: number
  seasonalityPriorScale: number
}

export interface Changepoint {
  ds: string
  /** Position in model time (0 = first training day, 1 = last). */
  t: number
  /** Fitted change of the growth rate (in scaled units: y / yScale per unit of t). */
  delta: number
}

export interface Metrics {
  trainMae: number
  trainRmse: number
  /** Validation mode only. */
  mae?: number
  rmse?: number
  /** Validation days within ±EVENT_RADIUS days of a Super Bowl or Draft. */
  eventMae?: number
  eventDays?: number
}

/** One fitted column of the design matrix, e.g. yearly_delim_3 or superbowl_delim_-1. */
export interface FeatureColumn {
  name: string
  /** Component it belongs to: the part before _delim_ (yearly, superbowl, nfl_season_regressor, …). */
  component: string
  mode: SeasonalityMode
  priorScale: number
}

export interface FitResult {
  config: ProphetConfig
  /** All rows: training history, then the validation window or the forecast horizon. */
  ds: string[]
  day: number[]
  /** Observed values (NaN where there is none, i.e. in the forecast horizon). */
  y: number[]
  nTrain: number
  yhat: number[]
  yhatLower: number[]
  yhatUpper: number[]
  trend: number[]
  /** Prophet's trend_lower / trend_upper: the 80% interval of the sampled trends (equal to `trend` in the history). */
  trendLower: number[]
  trendUpper: number[]
  /**
   * The 80% interval of yhat from trend uncertainty alone (no observation noise). Equal to `yhat` in the
   * history; in the future it is the part of the band that grows with the horizon.
   */
  trendOnlyLower: number[]
  trendOnlyUpper: number[]
  /**
   * One series per component, in data units for additive components and as a relative factor for
   * multiplicative ones (Prophet's convention): each seasonality, each holiday, `holidays`, the regressor,
   * `extra_regressors_additive|multiplicative`, `additive_terms`, `multiplicative_terms`.
   */
  components: Record<string, number[]>
  /** Component names per mode, like Prophet's component_modes. */
  modes: Record<SeasonalityMode, string[]>
  changepoints: Changepoint[]
  columns: FeatureColumn[]
  params: { k: number; m: number; sigmaObs: number; delta: number[]; beta: number[] }
  /** Prophet's scaling; `regressor` is the season regressor's standardisation (mu 0, std 1 when it is binary). */
  scaling: { yScale: number; startDay: number; tScaleDays: number; regressor?: { mu: number; std: number } }
  holidayNames: string[]
  metrics: Metrics
  /** Number of fitted parameters (k, m, deltas, betas, sigma). */
  nParams: number
  fit: { iterations: number; ms: number; converged: boolean }
}
