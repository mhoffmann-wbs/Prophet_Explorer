// Texts of the A/B compare page: intro, suggested pairs with their lessons, labels for the settings that differ,
// chart captions and takeaway. Numbers are never written here: the page shows the engine's own metrics.
import type { ProphetConfig } from '../sim/types'

export const COMPARE_INTRO = {
  lead: 'Fit two models on the same data and put them side by side. A and B are both trained on the same history and scored on the same held-out days, so every difference you see comes from the settings that differ, and nothing else.',
  howTo: [
    'Pick one of the suggested comparisons, or choose any setup for A and B, then change single settings with “Edit settings”.',
    'Read the metrics first: B − A below zero means B makes smaller errors.',
    '“Where B wins” shows when in the year the difference comes from. A model can have a much better MAE and still win on only half of the days.',
    '“Building blocks” shows how each model splits the forecast into its parts, in points, so you can see which block took over what.',
  ],
}

export interface Pair {
  a: string
  b: string
  /** Short button label. */
  title: string
  /** The question this comparison answers. */
  question: string
  /** What to look at, standing on its own. */
  lookAt: string
  /** Settings B adds on top of its setup (for a comparison no named setup covers), and how its label says so. */
  bPatch?: Partial<ProphetConfig>
  bSuffix?: string
}

/** Suggested comparisons, in the order of the setup story. Setup ids as in src/sim/setups.ts. */
export const PAIRS: Pair[] = [
  {
    a: 'setup-2-yearly',
    b: 'setup-3-weekly',
    title: 'One weekly pattern',
    question: 'Does a weekly pattern help, if it is the same all year?',
    lookAt:
      'B wins clearly from September to January, when there are games on Sundays, Mondays and Thursdays. From March to July it is worse than A: the same game-day zigzag runs through the summer, when there are no games. See “Where B wins”.',
  },
  {
    a: 'setup-3-weekly',
    b: 'setup-4-events',
    title: 'NFL events',
    question: 'Do the Super Bowl and the Draft earn their place?',
    lookAt:
      'The MAE hardly moves, but the event-days MAE drops a lot. “Where B wins” is flat all year except for two bumps: early February (Super Bowl) and late April (Draft).',
  },
  {
    a: 'setup-4-events',
    b: 'setup-4-events',
    bPatch: { countryHolidays: 'US' },
    bSuffix: '+ US',
    title: 'Public holidays',
    question: 'Do the US public holidays help to forecast NFL interest?',
    lookAt:
      'The MAE drops a little, yet B is closer to the data on fewer days than A. The whole gain sits on a handful of holidays: in “Where B wins” the biggest bump is in late November, which is Thanksgiving, with NFL games every year. Smaller bumps mark Martin Luther King Jr. Day (January), Labor Day (September) and Christmas. The dip in June is Juneteenth: with only three past dates to learn from, B gets it wrong.',
  },
  {
    a: 'setup-4-events',
    b: 'setup-5-regressor',
    title: 'Season regressor',
    question: 'Is the season regressor new information?',
    lookAt:
      'The forecasts lie almost on top of each other and the MAE stays the same. In “Building blocks” the regressor takes over part of the yearly curve and the trend: the same season, split differently. It knows nothing the yearly seasonality didn’t.',
  },
  {
    a: 'setup-4-events',
    b: 'setup-6-conditional-weekly',
    title: 'Weekly by phase',
    question: 'What if the weekly pattern depends on the season phase?',
    lookAt:
      'The biggest step in the setup story. B wins by several points a day during the season and a little in the summer, and its train MAE drops too. Zoom into a summer month and a season month to see the zigzag only where the games are.',
  },
  {
    a: 'setup-7-full-calendar',
    b: 'setup-8-multiplicative',
    title: 'Multiplicative',
    question: 'Should the seasonal swings grow with the level?',
    lookAt:
      'Same building blocks, only the mode differs. B is closer to the data on most days of the year. In “Building blocks” its yearly and weekly parts are bigger, by several points a day during the season: they are a share of the trend, and the trend is at its highest at the end of the data.',
  },
  {
    a: 'setup-4-events',
    b: 'setup-9-over-flexible',
    title: 'Flexible trend',
    question: 'Does a more flexible trend forecast better?',
    lookAt:
      'The train MAE is the same, but on unseen days B is worse almost all year. Only the trend differs between the two: B’s trend bends near the end of the training data and carries that bend into the forecast.',
  },
]

/** Default comparison when nothing is stored yet. */
export const DEFAULT_PAIR = PAIRS[0]

/** How each setting is called on the page (paths as from changedPaths). */
export const SETTING_LABEL: Record<string, string> = {
  growth: 'Growth',
  cap: 'Cap',
  seasonalityMode: 'Seasonality mode',
  'yearly.on': 'Yearly',
  'yearly.fourier': 'Yearly Fourier order',
  'weekly.on': 'Weekly',
  'weekly.fourier': 'Weekly Fourier order',
  'weekly.conditional': 'Weekly by phase',
  'weekly.preseason': 'Own preseason week',
  'weekly.postseason': 'Own postseason week',
  'regressor.on': 'Season regressor',
  'regressor.preseason': 'Regressor preseason value',
  'regressor.postseason': 'Regressor postseason value',
  'regressor.priorScale': 'Regressor prior scale',
  'superBowl.on': 'Super Bowl',
  'superBowl.lower': 'Super Bowl days before',
  'superBowl.upper': 'Super Bowl days after',
  'draft.on': 'NFL Draft',
  'draft.lower': 'Draft days before',
  'draft.upper': 'Draft days after',
  countryHolidays: 'Public holidays',
  holidaysPriorScale: 'Holidays prior scale',
  changepointPriorScale: 'Trend flexibility',
  changepointRange: 'Changepoint range',
  seasonalityPriorScale: 'Seasonality prior scale',
}

/** A setting's value as shown in the "what differs" chips. */
export function settingValue(c: ProphetConfig, path: string): string {
  const v = path.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], c)
  if (typeof v === 'boolean') return v ? 'on' : 'off'
  if (v === null) return 'none'
  if (path === 'changepointRange') return `${Math.round((v as number) * 100)}%`
  return String(v)
}

/**
 * Settings that only matter while another one is on (e.g. the Draft window while the Draft is off). A difference
 * in them changes nothing in the fit, so the chips grey them out.
 */
export function settingActive(c: ProphetConfig, path: string): boolean {
  if (path.startsWith('yearly.') && path !== 'yearly.on') return c.yearly.on
  if (path === 'weekly.fourier' || path === 'weekly.conditional') return c.weekly.on
  if (path === 'weekly.preseason' || path === 'weekly.postseason') return c.weekly.on && c.weekly.conditional
  if (path.startsWith('regressor.') && path !== 'regressor.on') return c.regressor.on
  if (path.startsWith('superBowl.') && path !== 'superBowl.on') return c.superBowl.on
  if (path.startsWith('draft.') && path !== 'draft.on') return c.draft.on
  if (path === 'cap') return c.growth === 'logistic'
  return true
}

export const COMPARE_CAPTIONS = {
  chart:
    'Both models’ predictions on one chart: A as a solid line, B as a dashed one. Grey is the training data, dots are the held-out days. Hover for both errors on a day, drag across the chart to zoom in.',
  chartForecast:
    'Both models’ forecasts on one chart: A as a solid line, B as a dashed one, grey is the data they were trained on. There is no actual data in the future, so this only shows where the two disagree. Hover for both values on a day, drag across the chart to zoom in.',
  gap: 'For each held-out day: A’s error minus B’s error (both as absolute values, averaged over a week so the curve is readable). Above zero B is closer to the data, below zero A is. The shaded area is where the MAE difference comes from.',
  blocks:
    'Each building block’s contribution to the forecast, in points. Multiplicative blocks are converted to points (share × trend), so an additive and a multiplicative model can be compared. “Average” is the mean size of the block, “largest” its biggest single-day effect. The weekly block is shown as an average week, in season (regular season and playoffs) and off-season.',
  sharedWindow: 'A and B always share the validation window (or forecast horizon), so their numbers are comparable.',
}

export const COMPARE_TAKEAWAY =
  'Compare one change at a time. When two models differ in a single setting, the difference in their errors is that setting’s effect, and “Where B wins” shows when in the year it pays off. A better MAE can come from a few big wins (game days, events) or from many small ones, and two models with the same MAE can split the forecast into very different building blocks.'

/** Presenter bar, when the two sides are not one of the suggested pairs. */
export const COMPARE_PRESENT_START =
  'Two models, the same data, the same held-out days: every difference comes from the settings that differ. ▶ loads the suggested comparisons one by one, in the order of the setup story.'
