// Display names of the countries whose public holidays the model can add (Prophet's built-in calendars).
import type { Country } from '../sim/types'

export const COUNTRY_NAMES: Record<Country, string> = {
  US: 'United States',
  CA: 'Canada',
  GB: 'United Kingdom',
  DE: 'Germany',
  FR: 'France',
  JP: 'Japan',
  AU: 'Australia',
}
