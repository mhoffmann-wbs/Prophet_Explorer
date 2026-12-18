// Display values derived from a FitResult (no model logic: they only read fitted parameters).
import { REGRESSOR } from '../../sim/features'
import type { FitResult } from '../../sim/types'

/** Prophet's regressor_coefficients(): the effect of one unit of the regressor, in points (additive) or as a share of the trend (multiplicative). */
export function regressorCoefficient(r: FitResult): number | undefined {
  const j = r.columns.findIndex((c) => c.name === REGRESSOR)
  if (j < 0) return undefined
  const std = r.scaling.regressor?.std ?? 1
  return r.columns[j].mode === 'additive' ? (r.params.beta[j] * r.scaling.yScale) / std : r.params.beta[j] / std
}
