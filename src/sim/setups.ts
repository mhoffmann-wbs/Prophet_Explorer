// The named setups: the teaching backbone of the scoreboard and the one-click presets. Each one shows one idea
// (PLAN.md, "Setups"). The configs mirror CONFIGS in scripts/export_reference.py, so every setup has a real-Prophet
// fixture with the same id; setups.test.ts checks that they stay identical.
import { DEFAULT_CONFIG } from './config'
import type { ProphetConfig } from './types'

export interface Setup {
  /** Same id as the fixture in src/sim/__fixtures__/. */
  id: string
  n: number
  name: string
  config: ProphetConfig
  /** The setup it adds to, for the "what changed" chips (undefined: starts from scratch). */
  builds?: string
}

type Patch = { [K in keyof ProphetConfig]?: ProphetConfig[K] extends object ? Partial<ProphetConfig[K]> : ProphetConfig[K] }

/** DEFAULT_CONFIG with the patch applied; nested objects are merged, like cfg() in export_reference.py. */
function cfg(...patches: Patch[]): ProphetConfig {
  const c = structuredClone(DEFAULT_CONFIG) as unknown as Record<string, unknown>
  for (const patch of patches)
    for (const [key, value] of Object.entries(patch))
      c[key] = value && typeof value === 'object' ? { ...(c[key] as object), ...value } : value
  return c as unknown as ProphetConfig
}

const EVENTS: Patch = { superBowl: { on: true }, draft: { on: true } }
const WEEKLY: Patch = { weekly: { on: true } }
const REG: Patch = { regressor: { on: true } }
const FULL_CALENDAR: Patch = {
  weekly: { on: true, conditional: true, preseason: true, postseason: true },
  regressor: { on: true, preseason: 0.3, postseason: 1.5 },
  ...EVENTS,
}

export const SETUPS: Setup[] = [
  { id: 'setup-1-trend-only', n: 1, name: 'Trend only', config: cfg({ yearly: { on: false } }) },
  { id: 'setup-2-yearly', n: 2, name: '+ Yearly', config: cfg(), builds: 'setup-1-trend-only' },
  { id: 'setup-3-weekly', n: 3, name: '+ Weekly', config: cfg(WEEKLY), builds: 'setup-2-yearly' },
  { id: 'setup-4-events', n: 4, name: '+ NFL events', config: cfg(WEEKLY, EVENTS), builds: 'setup-3-weekly' },
  { id: 'setup-5-regressor', n: 5, name: '+ Season regressor', config: cfg(WEEKLY, EVENTS, REG), builds: 'setup-4-events' },
  {
    id: 'setup-6-conditional-weekly',
    n: 6,
    name: 'Conditional weekly',
    config: cfg({ weekly: { on: true, conditional: true } }, EVENTS),
    builds: 'setup-4-events',
  },
  { id: 'setup-7-full-calendar', n: 7, name: 'Full NFL calendar', config: cfg(FULL_CALENDAR), builds: 'setup-6-conditional-weekly' },
  {
    id: 'setup-8-multiplicative',
    n: 8,
    name: 'Full calendar, multiplicative',
    config: cfg(FULL_CALENDAR, { seasonalityMode: 'multiplicative' }),
    builds: 'setup-7-full-calendar',
  },
  {
    id: 'setup-9-over-flexible',
    n: 9,
    name: 'Over-flexible trend',
    config: cfg(WEEKLY, EVENTS, { changepointPriorScale: 0.5, changepointRange: 0.95 }),
    builds: 'setup-4-events',
  },
]

export const setupById = (id: string): Setup | undefined => SETUPS.find((s) => s.id === id)

/** Paths (like weekly.conditional) whose value differs between two configs. */
export function changedPaths(a: ProphetConfig, b: ProphetConfig): string[] {
  const out: string[] = []
  const walk = (x: unknown, y: unknown, path: string) => {
    if (x && y && typeof x === 'object' && typeof y === 'object') {
      for (const k of Object.keys(y)) walk((x as Record<string, unknown>)[k], (y as Record<string, unknown>)[k], path ? `${path}.${k}` : k)
    } else if (x !== y) out.push(path)
  }
  walk(a, b, '')
  return out
}

/** The setup whose config equals this one, if any. */
export function matchSetup(c: ProphetConfig): Setup | undefined {
  return SETUPS.find((s) => changedPaths(s.config, c).length === 0)
}
