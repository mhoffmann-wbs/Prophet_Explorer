import { EVENT_RADIUS } from './config'
import { toDay } from './data'
import { DRAFT_DATES, SUPER_BOWL_DATES } from './nfl/calendar'
import type { Metrics } from './types'

const EVENT_DAYS = new Set(
  [...SUPER_BOWL_DATES, ...DRAFT_DATES].flatMap((d) => {
    const day = toDay(d)
    return Array.from({ length: 2 * EVENT_RADIUS + 1 }, (_, k) => day - EVENT_RADIUS + k)
  }),
)

/** Is this day within ±EVENT_RADIUS days of a Super Bowl or Draft? */
export const isEventDay = (day: number) => EVENT_DAYS.has(day)

function errors(y: ArrayLike<number>, yhat: ArrayLike<number>, rows: number[]) {
  let abs = 0
  let sq = 0
  for (const i of rows) {
    const e = y[i] - yhat[i]
    abs += Math.abs(e)
    sq += e * e
  }
  return { mae: abs / rows.length, rmse: Math.sqrt(sq / rows.length) }
}

const range = (a: number, b: number) => Array.from({ length: b - a }, (_, i) => a + i)

/** Training errors always; validation errors (incl. event-days MAE) when the rows after nTrain have observations. */
export function computeMetrics(day: number[], y: number[], yhat: ArrayLike<number>, nTrain: number, validation: boolean): Metrics {
  const train = errors(y, yhat, range(0, nTrain))
  const metrics: Metrics = { trainMae: train.mae, trainRmse: train.rmse }
  if (validation) {
    const rows = range(nTrain, y.length)
    const val = errors(y, yhat, rows)
    const eventRows = rows.filter((i) => isEventDay(day[i]))
    metrics.mae = val.mae
    metrics.rmse = val.rmse
    metrics.eventDays = eventRows.length
    if (eventRows.length) metrics.eventMae = errors(y, yhat, eventRows).mae
  }
  return metrics
}
