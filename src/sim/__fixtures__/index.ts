// Real-Prophet reference fits, written by scripts/export_reference.py. Only tests import this.

export interface Fixture {
  id: string
  /** Same shape as the engine's ProphetConfig (M3). */
  config: Record<string, unknown> & { validation: boolean; periods: number }
  scaling: { yScale: number; start: string; tScaleDays: number; nTrain: number; regressor: Record<string, [mu: number, std: number]> }
  changepoints: string[]
  params: { k: number; m: number; sigmaObs: number; delta: number[]; beta: number[]; betaNames: string[]; priorScales: number[] }
  /** Component names per mode (sorted), incl. the group components. */
  modes: { additive: string[]; multiplicative: string[] }
  trainHolidays: string[]
  metrics: { trainMae: number; trainRmse: number; mae?: number; rmse?: number; eventMae?: number; eventDays?: number }
  fitSeconds: number
  /** Every `stride`-th forecast row: ds, yhat, yhat_lower/upper, trend and one array per component column. */
  forecast: { stride: number; ds: string[] } & Record<string, number[]>
}

const files = import.meta.glob<Fixture>('./*.json', { eager: true, import: 'default' })

export const FIXTURES: Record<string, Fixture> = Object.fromEntries(
  Object.values(files).map((f) => [f.id, f]),
)

export function fixture(id: string): Fixture {
  const f = FIXTURES[id]
  if (!f) throw new Error(`No fixture "${id}". Run scripts/export_reference.py.`)
  return f
}
