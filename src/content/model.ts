// Texts of the model workspace: page intro, how-to-read captions per decomposition chart, takeaway.

export const MODEL_INTRO = {
  lead: 'Prophet (by Meta) splits a series into building blocks: a trend, yearly and weekly seasonality, special events and extra regressors. It fits each block and adds them up, which makes its forecasts easy to explain.',
  tryThis: [
    'Go through “Start from a setup” from 1 to 9: each setup adds one idea. The Setups page scores all nine side by side.',
    'Turn on Weekly, then Model Super Bowls and Model NFL Draft. Watch the MAE and the event-days MAE in “Your experiments”.',
    'Move Trend flexibility to the far right. Does the forecast start chasing every wiggle? Compare training and validation MAE.',
    'Scroll down to “Decomposing the NFL cycle” to see each building block on its own.',
  ],
}

export const TAKEAWAY =
  'Prophet shines when you tell it about the domain, but not every piece of domain knowledge helps. The NFL events fix their own few days. The season regressor adds almost nothing, because the yearly seasonality already knows when the season is. The big win is a weekly pattern that depends on the season phase (advanced: Conditional weekly patterns), because game days only matter when there are games.'

/** The "Split the band" toggle on the forecast chart. Claims checked in src/sim/band.test.ts. */
export const BAND_SPLIT = {
  label: 'Split the band',
  key: 'From the trend',
  help: 'The band has two sources. Noise: the data scatters around the fit by about the same amount every day, so this part is as wide in the history as in the future. Trend: Prophet assumes the trend may keep changing as often and as strongly as it did in the history, and simulates 1,000 possible futures. Only this part (the darker band) grows with the horizon. On this series it is tiny for every setup (under 2 points of a 10–28 point band after a year), so the band hardly fans out. To see the fan, set Trend flexibility to 0.5 and forecast 5 years: the band becomes more than three times as wide as in the history, almost all of it from the trend.',
}

/** How to read each decomposition chart. */
export const DECOMP = {
  trend:
    'The long-term level without any seasonality. The trend may change its slope at the changepoints (ticks at the bottom: taller = bigger change, coloured = steeper, grey = flatter). In the forecast it continues with the last slope.',
  yearly:
    'The same curve is added every year: how far above or below the trend a day of the year sits. It rises with the preseason in August, stays high through the season and drops after the Super Bowl in February.',
  weekly:
    'How much each weekday sits above or below the week’s average. With conditional patterns there is one set of bars per season phase, so you can see that Sundays (and Monday nights) only stand out during the season. In the off-season the week is flat.',
  regressor:
    'The season regressor’s contribution over the last two years: the fitted coefficient times the regressor’s value (1 in the regular season, your multipliers in pre- and postseason, 0 in the off-season).',
  superbowl:
    'The fitted effect of each day of the Super Bowl window. Prophet learns one number per day offset and adds it on every Super Bowl in the data.',
  nfl_draft:
    'The fitted effect of each day of the NFL Draft window, learned from every past draft and added on the next one.',
  country:
    'The fitted effect of each public holiday in the window. Most are small, but some coincide with football: Thanksgiving has its traditional NFL games (in the US calendar it gets one of the biggest effects in the model), and New Year’s Day falls in the last regular-season week.',
}
