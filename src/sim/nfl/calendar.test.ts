import { describe, expect, it } from 'vitest'
import { toDay } from '../data'
import { nflYearOf, phaseOf } from './calendar'

const phase = (d: string) => phaseOf(toDay(d))

describe('NFL calendar', () => {
  it('assigns phases from the schedule (2024 season)', () => {
    expect(phase('2024-07-24')).toBe('off')
    expect(phase('2024-07-25')).toBe('pre')
    expect(phase('2024-09-04')).toBe('pre')
    expect(phase('2024-09-05')).toBe('regular')
    expect(phase('2025-01-10')).toBe('regular')
    expect(phase('2025-01-11')).toBe('post')
    expect(phase('2025-02-09')).toBe('post') // Super Bowl LIX
    expect(phase('2025-02-10')).toBe('off')
  })

  it('approximates phases by month after the last scheduled Super Bowl', () => {
    expect(phase('2028-08-15')).toBe('pre')
    expect(phase('2028-10-01')).toBe('regular')
    expect(phase('2029-01-20')).toBe('post')
    expect(phase('2029-05-01')).toBe('off')
  })

  it('starts each NFL year with the draft', () => {
    expect(nflYearOf(toDay('2024-04-24'))).toBe(2023)
    expect(nflYearOf(toDay('2024-04-25'))).toBe(2024)
    expect(nflYearOf(toDay('2009-01-01'))).toBe(2008)
  })
})
