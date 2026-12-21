// The Glossary page lists every term of the glossary exactly once, and its links point at pages that exist.
import { describe, expect, it } from 'vitest'
import { GLOSSARY, GLOSSARY_GROUPS } from '../content/glossary'
import { PAIRS } from '../content/compare'
import { BLOCK_IDS } from '../content/blocks'
import { SETUPS } from './setups'

describe('glossary page', () => {
  const entries = GLOSSARY_GROUPS.flatMap((g) => g.entries)

  it('lists every term exactly once', () => {
    expect(entries.map((e) => e.id).sort()).toEqual(Object.keys(GLOSSARY).sort())
  })

  it('links only to playgrounds and setup pairs that exist', () => {
    for (const [, route, param] of entries.flatMap((e) => e.seeAlso ?? [])) {
      if (route === 'blocks') expect(BLOCK_IDS).toContain(param)
      if (route === 'compare' && param) {
        const [a, b] = param.split('-vs-').map(Number)
        expect(SETUPS.some((s) => s.n === a) && SETUPS.some((s) => s.n === b)).toBe(true)
      }
    }
    expect(PAIRS.length).toBeGreaterThan(0)
  })
})
