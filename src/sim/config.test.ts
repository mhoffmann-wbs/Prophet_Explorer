import { expect, it } from 'vitest'
import { configKey, DEFAULT_CONFIG } from './config'

it('gives the same cache key whatever the property order', () => {
  const reordered = Object.fromEntries(Object.entries(DEFAULT_CONFIG).reverse()) as typeof DEFAULT_CONFIG
  expect(configKey(reordered)).toBe(configKey(DEFAULT_CONFIG))
  expect(configKey({ ...DEFAULT_CONFIG, periods: 364 })).not.toBe(configKey(DEFAULT_CONFIG))
})
