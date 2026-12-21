// Texts of the start page: the intro and one tile per section, in the suggested order for self-study.
import type { RouteId } from '../ui/routes'

export interface HomeTile {
  route: Exclude<RouteId, 'home'>
  title: string
  /** What you do on the page, one sentence. */
  what: string
  /** What you take away from it. */
  learn: string
}

export const HOME_TILES: HomeTile[] = [
  {
    route: 'data',
    title: 'Data',
    what: 'Explore 15 years of daily Google searches for “NFL”: zoom in, mark the season phases, Super Bowls and Drafts, and compare years.',
    learn: 'Which patterns a model has to learn before you fit anything.',
  },
  {
    route: 'model',
    title: 'Model',
    what: 'Build your own Prophet model: switch blocks on and off, tune them, and watch the forecast, the metrics and the decomposition update.',
    learn: 'What each setting does, and how to check a forecast on days the model has never seen.',
  },
  {
    route: 'blocks',
    title: 'Building blocks',
    what: 'Five playgrounds take one block apart each, with everything else held fixed.',
    learn: 'How the trend bends, how waves add up to a yearly or weekly pattern, and what events, holidays and regressors learn.',
  },
  {
    route: 'setups',
    title: 'Setups',
    what: 'Nine ready-made setups add one idea at a time, and a scoreboard scores all of them on the same held-out year.',
    learn: 'Which ideas pay off, which are redundant, and why more flexibility can hurt.',
  },
  {
    route: 'compare',
    title: 'A/B compare',
    what: 'Fit two models side by side on the same data, starting from a suggested pair or your own settings.',
    learn: 'Exactly what one changed setting does, since nothing else differs.',
  },
]

export const HOME_PRESENT =
  'Press 📽 Present at the top: the type gets larger and every page gets a Step-by-Step bar. Use ◀ ▶, the arrow keys or a presentation clicker to build the model block by block, tour the data, or walk through the setups.'
