import schedule from '../../data/nfl_schedule.json'
import { toDay } from '../data'

// Same rules as scripts/nfl.py (and the original nfl_schedule.py). Both read src/data/nfl_schedule.json.

export interface NflSeason {
  season: number
  draft: string
  preseason: string
  regular: string
  postseason: string
  superBowl: string
  superBowlName: string
}

export const SEASONS: NflSeason[] = schedule.seasons
export const SUPER_BOWL_DATES = SEASONS.map((s) => s.superBowl)
export const DRAFT_DATES = SEASONS.map((s) => s.draft)

export type Phase = 'pre' | 'regular' | 'post' | 'off'
export const PHASE_LABEL: Record<Phase, string> = {
  pre: 'Preseason',
  regular: 'Regular season',
  post: 'Postseason',
  off: 'Off-season',
}

const RANGES = SEASONS.map((s) => ({
  pre: toDay(s.preseason),
  reg: toDay(s.regular),
  post: toDay(s.postseason),
  sb: toDay(s.superBowl),
}))
const LAST_SB = RANGES[RANGES.length - 1].sb

/** NFL phase of a day. After the last scheduled Super Bowl: Aug = pre, Sep–Dec = regular, Jan–Feb = post. */
export function phaseOf(day: number): Phase {
  if (day > LAST_SB) {
    const month = new Date(day * 86_400_000).getUTCMonth() + 1
    return month === 8 ? 'pre' : month >= 9 ? 'regular' : month <= 2 ? 'post' : 'off'
  }
  for (const r of RANGES) {
    if (day >= r.pre && day < r.reg) return 'pre'
    if (day >= r.reg && day < r.post) return 'regular'
    if (day >= r.post && day <= r.sb) return 'post'
  }
  return 'off'
}

const DRAFT_DAYS = DRAFT_DATES.map(toDay)

/** The NFL league year a day belongs to: it starts with that year's draft (late April). */
export function nflYearOf(day: number): number {
  let year = SEASONS[0].season - 1
  for (let i = 0; i < DRAFT_DAYS.length && day >= DRAFT_DAYS[i]; i++) year = SEASONS[i].season
  return year
}
