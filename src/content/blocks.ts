// Texts of the building-block playgrounds: what each block is, what to try, how to read the charts, the takeaway.
// The claims follow the engine's own sweeps on this data (see PLAN.md, M6; the weekly Fourier and holiday claims are
// checked in src/sim/blocks.test.ts); numbers are shown live, never written here.

export interface BlockText {
  title: string
  /** One line for the tab and the page heading. */
  short: string
  /** Colour of the block's swatch: a component (comp-*), or `seasonal` for yearly and weekly together. */
  comp: 'trend' | 'seasonal' | 'events' | 'holidays' | 'regressor'
  intro: string
  base: string
  tryThis: string[]
  captions: Record<string, string>
  takeaway: string
}

export const BLOCKS_INTRO =
  'Each playground takes one building block of Prophet apart. You change only that block, the rest of the model stays fixed, and you see what the block learned and what it does to the forecast. Nothing here changes your settings on the Model page.'

export const BLOCKS: Record<'changepoints' | 'fourier' | 'events' | 'holidays' | 'regressor', BlockText> = {
  changepoints: {
    title: 'Changepoints: how the trend bends',
    short: 'Changepoints',
    comp: 'trend',
    intro:
      'Prophet’s trend is a line that may change its slope at 25 potential changepoints, spread evenly over the first part of the training history. Every changepoint gets a slope change, but a Laplace prior pulls most of them to zero. Trend flexibility (the changepoint prior scale) sets how strongly: small values keep the trend stiff, large values let it bend at many changepoints.',
    base: 'Starts from setup 4 (yearly + weekly + NFL events).',
    tryThis: [
      'Move Trend flexibility to the far left. How many changepoints are still in use? Then move it to the far right.',
      'Set the changepoint range to 95% at high flexibility. The trend can now bend close to the end of the training data, and the forecast carries that last bend forward.',
      'Look at the MAE chart: training error barely moves, while the validation error goes up as the trend gets more flexible.',
    ],
    captions: {
      trend:
        'The fitted trend (solid in training, dashed in the validation year) against the 365-day average of the data. Dotted lines mark the 25 potential changepoints. In the shaded part at the end there are none, so the trend runs straight there and into the forecast. The faint line is the trend with the default settings (flexibility 0.05, range 80%).',
      changes:
        'How much the slope changes at each potential changepoint, in points of search interest per year. Most are zero: the prior lets only a few changepoints matter. The higher the flexibility, the more and bigger bars. Read them as where and roughly how strongly the trend bends, not as exact values: neighbouring changepoints can share a bend in different ways that give almost the same trend line, so another fit (or real Prophet) may put a bar on the next changepoint instead. The same goes for the starting slope. The slope carried into the forecast, on the other hand, is pinned down well.',
      sweep:
        'Training and validation MAE for 8 flexibility values with your changepoint range (log scale). On this series the seasonality does most of the work, so the trend’s flexibility only shifts the error a little, but more flexibility never helps the validation year.',
    },
    takeaway:
      'Flexibility lets the trend fit the past more closely, but the forecast only continues the trend’s last slope. A trend that bends near the end of the history extrapolates that bend into the future. On this data a stiff trend forecasts best.',
  },
  fourier: {
    title: 'Fourier terms: building a seasonal curve from waves',
    short: 'Fourier terms',
    comp: 'seasonal',
    intro:
      'Prophet builds every seasonality from sine and cosine waves. Order 1 is one wave per period (a year, or a week), order 2 adds a wave that goes up and down twice per period, and so on. Prophet fits one height per wave, and the sum of all waves is the seasonal curve. The Fourier order sets how many waves there are, and so how sharp the curve’s peaks and drops can get. Switch between the yearly and the weekly seasonality: they are built the same way, but behave very differently.',
    base: 'Yearly starts from setup 2 (trend + yearly seasonality), weekly from setup 3 (+ weekly seasonality).',
    tryThis: [
      'Yearly: set the Fourier order to 1. One smooth wave cannot show both the quick rise in August and the sudden drop after the Super Bowl.',
      'Drag “Show waves up to” from 1 to the full order and watch the dashed sum approach the full curve.',
      'Look at the wave heights: the first few orders carry most of the curve, the high ones only add detail.',
      'Switch to weekly and move the order from 1 to 6. The error improves up to order 3, then stops changing at all. Why? Look at the wave heights.',
    ],
    captions: {
      waves:
        'One calendar year of the yearly seasonality. Thick line: the full fitted curve. Dashed: the sum of the first waves only. Thin: the last wave added on its own.',
      amplitude:
        'How tall each fitted wave is. A tall wave shapes the curve a lot, a short one only adds a small wiggle. The highlighted bar is the last wave in the dashed sum.',
      sweep:
        'Training and validation MAE for 8 Fourier orders. More waves help, but each extra wave helps less than the one before. With 14 years of data the yearly curve is well pinned down, so even order 30 doesn’t overfit here.',
      wavesWeekly:
        'One week of the weekly seasonality, Monday to Sunday. Thick line: the full fitted curve. Dashed: the sum of the first waves only. Thin: the last wave added on its own. The data has one value per day, so the model only ever uses the curve at the dots (midnight of each day). In between, the waves can wiggle freely.',
      amplitudeWeekly:
        'How tall each fitted wave is. From order 4 on, the heights are shared between pairs of waves: on whole days, wave 4 takes the same values as wave 3, wave 5 the same as wave 2 and wave 6 the same as wave 1. The highlighted bar is the last wave in the dashed sum.',
      sweepWeekly:
        'Training and validation MAE for weekly orders 1 to 6. A week has only 7 days, and 3 waves (6 heights) plus the overall level can already give each day any value it needs. From order 4 on, the extra waves only repeat the first three on whole days, so the model and its error stay exactly the same.',
    },
    takeaway:
      'Low orders give a smooth curve, high orders a sharp one. For the yearly seasonality more waves keep helping a little, with diminishing returns: most of the yearly pattern sits in the first few waves. The weekly seasonality is different: on daily data a week has only 7 distinct days, so order 3 already fits any weekly shape, and a higher order adds parameters without changing the model.',
  },
  events: {
    title: 'Events: one effect per day of the window',
    short: 'Events',
    comp: 'events',
    intro:
      'Prophet models special days as holidays. For each event you set a window: how many days before and after the event also get their own effect. Prophet then fits one number per day of the window, learned from every Super Bowl or Draft in the training data, and adds it again on the next one. The holidays prior scale limits how large those effects may get.',
    base: 'Starts from setup 4 (yearly + weekly + NFL events). Your window replaces the one of the event you pick.',
    tryThis: [
      'Look at the Super Bowl’s effects: the biggest one is on the day after the game, not on the game day. In this data the spike shows up on the Monday, every year. Set “Days after” to 0 and watch the event-days MAE get worse.',
      'Widen the window to 7 days before and 7 after. The outer days are the Sundays before and after the Super Bowl, when there are no games, and they get large negative effects: the window is patching the weekly pattern, which expects a game-day bump on every Sunday.',
      'Lower the holidays prior scale towards 0.05. The effects shrink, yet the event-days MAE gets better: modest effects carry over better to an event the model hasn’t seen.',
      'Switch to the Draft. It runs over three days, and its effect is spread over the whole window, peaking the day after the first round.',
    ],
    captions: {
      calendar:
        'The days around the event in the validation year (data the model never saw). Dots: actual values. Solid line: the prediction with the events modelled. Faint dashed line: the same model without them (setup 3). The shaded band is the event window.',
      effects:
        'The fitted effect for each day of the window, added around every Super Bowl or Draft. A negative effect means the rest of the model predicts too much on that day, and the event corrects it. On Super Bowl Sunday that is the weekly pattern’s Sunday bump: the game day itself is lower in this data than a regular-season Sunday.',
    },
    takeaway:
      'An event fixes only the days in its window, which is why the yearly MAE barely notices it while the event-days MAE does. Put the window where the data reacts, which here is the day after the event. A wide window doesn’t stay neutral: its extra days soak up whatever the other blocks get wrong nearby. A smaller prior scale keeps the effects modest, and here that predicts the next event better.',
  },
  holidays: {
    title: 'Holidays: a country’s calendar as extra events',
    short: 'Holidays',
    comp: 'holidays',
    intro:
      'Prophet ships with the public holidays of many countries. Add a country and each of its holidays becomes an event of its own with a one-day window: Prophet fits one effect per holiday, learned from all its past dates, and adds it again on the next one. The holidays prior scale limits how large the effects may get. It is the same setting as for the Super Bowl and the Draft, so it changes those too.',
    base: 'Starts from setup 4 (yearly + weekly + NFL events) with US holidays. The NFL events stay in the model.',
    tryThis: [
      'Look at the United States’ effects. Which holiday gets by far the biggest one, and what does it have to do with football?',
      'Click a bar to see that holiday in the validation year, with and without the holidays.',
      'Switch to another country, for example Germany or Japan. The validation MAE barely moves: their holidays don’t change how often Americans search for “NFL”.',
      'Lower the holidays prior scale to 0.01. The holiday effects shrink, but so do the Super Bowl and Draft effects, and the event-days MAE gets much worse.',
    ],
    captions: {
      effects:
        'The fitted effect of each holiday, in calendar order: one number, added on the holiday’s date every year. Click a bar to see the holiday below. Read the small ones with care: a holiday comes once a year, so the model learns its effect from about 14 dates in training, and from even fewer for a newer one like Juneteenth.',
      calendar:
        'Three weeks on each side of the holiday in the validation year (data the model never saw). Dots: actual values. Solid line: the prediction with the holidays. Faint dashed line: the same model without them (setup 4).',
      countries:
        'Validation MAE with each country’s holidays at your prior scale, and without any. With the default prior scale (10), only the US calendar helps noticeably.',
    },
    takeaway:
      'Holidays help when they line up with what drives the series. Thanksgiving is an NFL day, with games every year, so the US calendar improves the forecast on that day a lot. A country whose holidays have nothing to do with the series only adds parameters. Each holiday has one date a year, so its effect is learned from few examples: read small effects as noise.',
  },
  regressor: {
    title: 'The season regressor: domain knowledge that may be redundant',
    short: 'Regressor',
    comp: 'regressor',
    intro:
      'An extra regressor is an input column the model gets for every day. Here it is the NFL season: 1 in the regular season, 0 in the off-season, and values you choose for the preseason and the postseason. Prophet fits one coefficient for it: how many points (or what share of the trend, in multiplicative mode) a regular-season day adds.',
    base: 'Starts from setup 5 (yearly + weekly + NFL events + season regressor).',
    tryThis: [
      'Look at the MAE with and without the regressor. With yearly seasonality on, the regressor adds almost nothing.',
      'Now switch yearly seasonality off. The regressor suddenly matters a lot: it is the only part of the model that knows when the season is.',
      'Raise the postseason value above 1. Playoff games draw more interest than regular-season games, but does the MAE agree?',
    ],
    captions: {
      signal:
        'The last two years: the regressor’s contribution (its value times the fitted coefficient) next to the yearly seasonality. Coloured backgrounds mark the preseason, regular season and postseason. When both lines follow the season, they compete for the same job.',
    },
    takeaway:
      'Domain knowledge only helps if the model doesn’t already have it. The yearly seasonality learns when the season is from the calendar, because the season falls on the same weeks every year. The regressor carries the same information, so it is redundant here. Without yearly seasonality it would be the most useful input in the model.',
  },
}

export type BlockId = keyof typeof BLOCKS
export const BLOCK_IDS = Object.keys(BLOCKS) as BlockId[]
