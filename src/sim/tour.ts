// The presenter's walk-through on the Model page: Prophet built block by block, one config per step. Apart from the
// first step (a stiff trend) every step is a named setup, so its numbers match the scoreboard. The narration is in
// src/content/present.ts (same ids); tour.test.ts checks the claims it makes on the engine's fits.
import { setupById } from './setups'
import type { ProphetConfig } from './types'

export interface TourStep {
  id: string
  config: ProphetConfig
  /** The named setup this step loads, if any. */
  setup?: string
}

const setup = (id: string, setupId: string): TourStep => ({ id, config: structuredClone(setupById(setupId)!.config), setup: setupId })

export const STIFF_TREND_PRIOR_SCALE = 0.001

export const TOUR_STEPS: TourStep[] = [
  { id: 'stiff-trend', config: { ...structuredClone(setupById('setup-1-trend-only')!.config), changepointPriorScale: STIFF_TREND_PRIOR_SCALE } },
  setup('trend', 'setup-1-trend-only'),
  setup('yearly', 'setup-2-yearly'),
  setup('weekly', 'setup-3-weekly'),
  setup('events', 'setup-4-events'),
  setup('regressor', 'setup-5-regressor'),
  setup('conditional', 'setup-6-conditional-weekly'),
  setup('multiplicative', 'setup-8-multiplicative'),
]
