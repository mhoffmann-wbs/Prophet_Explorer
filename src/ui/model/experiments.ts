import { useEffect } from 'react'
import { configKey } from '../../sim/config'
import type { FitResult, ProphetConfig } from '../../sim/types'
import { isConfig, useStored } from './state'

export interface Experiment {
  key: string
  config: ProphetConfig
  mae: number
  rmse: number
  eventMae?: number
  trainMae: number
  nParams: number
}

export const MAX_EXPERIMENTS = 10

/** Short human-readable summary of the settings that matter most. */
export function describeConfig(c: ProphetConfig): string {
  const season = [c.yearly.on && 'yearly', c.weekly.on && (c.weekly.conditional ? 'weekly by phase' : 'weekly')].filter(Boolean).join(' + ') || 'none'
  const events = [c.draft.on && 'Draft', c.superBowl.on && 'Super Bowl', c.countryHolidays && `${c.countryHolidays} holidays`].filter(Boolean).join(', ') || 'none'
  const parts = [`season: ${season}`, `events: ${events}`, `regressor: ${c.regressor.on ? 'on' : 'off'}`, `flexibility: ${c.changepointPriorScale.toFixed(3)}`]
  if (c.seasonalityMode === 'multiplicative') parts.push('multiplicative')
  if (c.growth === 'logistic') parts.push(`logistic (cap ${c.cap})`)
  return parts.join(' · ')
}

const isExperiments = (v: unknown) => Array.isArray(v) && v.every((e) => e && typeof e === 'object' && isConfig((e as Experiment).config) && typeof (e as Experiment).mae === 'number')

/** The last validated runs (stored across reloads), so students can compare their settings. */
export function useExperiments(result: FitResult | undefined) {
  const [log, setLog] = useStored<Experiment[]>('prophet-explorer:experiments', [], isExperiments)
  useEffect(() => {
    if (!result?.config.validation || result.metrics.mae === undefined) return
    const key = configKey(result.config)
    setLog((old) => {
      if (old.length && old[old.length - 1].key === key) return old
      const entry: Experiment = {
        key,
        config: result.config,
        mae: result.metrics.mae!,
        rmse: result.metrics.rmse!,
        eventMae: result.metrics.eventMae,
        trainMae: result.metrics.trainMae,
        nParams: result.nParams,
      }
      return [...old.filter((e) => e.key !== key), entry].slice(-MAX_EXPERIMENTS)
    })
  }, [result, setLog])
  return { log, clear: () => setLog([]) }
}
