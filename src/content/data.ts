// Texts of the data explorer page (#/data): intro, captions, the data description and the presenter's data tour.
// Ported from neural-net-playground/pages/utils/trends_explorer.py and rewritten to stand on their own.

export const DATA_INTRO = {
  lead: 'Before fitting any model, look at the data. This is the series every model in this app is trained on: how often people searched Google for “NFL”, every day from January 2010 to December 2024.',
  tryThis: [
    'Turn on “NFL phases” and “Super Bowl & Draft”. Which part of the year is busiest, and which day is the busiest of all?',
    'Drag across the chart to zoom into one season, then switch between daily and weekly. What disappears when you average each week?',
    'Open “Year over year”: every NFL year on top of each other. Is the shape the same every year? Is the level?',
  ],
}

export const DATA_TABS = [
  ['series', 'Series'],
  ['yoy', 'Year over year'],
  ['table', 'Table & export'],
  ['about', 'About the data'],
] as const

export const DATA_TEXT = {
  resolution:
    'Daily shows every data point. Weekly and monthly average the days of each week (Monday to Sunday) or calendar month, which hides the weekday zigzag and makes the slow changes easier to see.',
  phases:
    'Shades the NFL calendar behind the line: preseason (August), regular season (September to early January), postseason (playoffs up to the Super Bowl). Everything else is the off-season.',
  events: 'Marks every Super Bowl (SB) and NFL Draft (first day). Prophet can model both as holidays (Model page, Holidays).',
  seriesCaption:
    'Search interest per day (or the average per week or month). Hover for the value and the NFL phase, and drag across the chart to zoom in. The date fields above set the range for the numbers, the chart and the table.',
  yoyLead:
    'Each line is one NFL year, from May (after the draft) to the next April. Stacking the years on top of each other shows the seasonal pattern (the same shape every year) and the trend (lines moving up or down).',
  yoyCaption:
    'Grey: all other seasons. Dashed: the average season over the 14 complete NFL years. Every year shows the same shape: quiet summer, rising through the regular season, the highest weeks in the January playoffs, a sharp drop after the Super Bowl in February, and the small draft bump in late April. Click a season below the chart to highlight it.',
  levelTitle: 'Average interest per NFL year: the trend',
  levelCaption:
    'One bar per NFL year (May to April). The first and last bars cover only part of a year (2009/10: January to April 2010, 2024/25: May to December 2024), so compare the full seasons in between.',
  tableLead: 'The daily rows in the selected date range, with the NFL phase each day falls in.',
}

export const DATA_ABOUT = {
  title: 'Google search interest for “NFL”, 2010–2024',
  source:
    'Daily Google Trends search interest for the query “NFL”. Google Trends does not publish search counts. It publishes interest relative to the busiest day in the chosen period: 100 is the peak, 50 means half as many searches as on that day, and 0 means too few searches to measure.',
  points: [
    ['Regular season (September to December)', 'Weekly surges on game days, rising as the season goes on.'],
    ['Playoffs (January to early February)', 'Playoff Sundays bring the highest values of most years. The Super Bowl itself is a modest day for “NFL” searches: the bump comes on the Monday after, and then interest drops.'],
    ['NFL Draft (late April)', 'A short, reliable spike in the middle of the quiet off-season, highest the day after the first round.'],
    ['Off-season (May to July)', 'The yearly low: no games, little news.'],
  ],
  calendarTitle: 'The NFL calendar used by the app',
  calendarLead:
    'These dates drive the phase shading, the event markers, the season regressor, the conditional weekly patterns and the Super Bowl and Draft holidays. Each season starts with its draft in late April (May in 2014) and ends with the Super Bowl in February.',
}

/** The presenter's tour of the data: one view of this page per step (the views are set in src/ui/data/DataPage.tsx). */
export const DATA_TOUR = {
  name: 'Tour the data',
  start:
    'A short tour of the data before any model: what the series looks like, where the season comes from, and which patterns Prophet will have to learn. ▶ starts the tour.',
  steps: [
    {
      id: 'series',
      title: '15 years of searches',
      say: 'Fifteen years of daily Google searches for “NFL”, on a 0–100 scale where 100 is the busiest day of the whole period. Even at this distance, one pattern jumps out: the same rhythm every year.',
      lookAt: 'the low summers and the busy autumns. The busiest days of each year are Sundays during the season, most often in the January playoffs.',
    },
    {
      id: 'phases',
      title: 'The NFL calendar',
      say: 'Shade the NFL calendar: preseason in August, the regular season from September to early January, the playoffs up to the Super Bowl, and a long off-season.',
      lookAt: 'interest climbing through the regular season, peaking in the playoffs and dropping right after the Super Bowl. The off-season is the yearly low.',
    },
    {
      id: 'events',
      title: 'Super Bowl and Draft',
      say: 'Two dates do not follow the weekly game rhythm: the Super Bowl in February and the NFL Draft in late April. Surprisingly, the Super Bowl is a modest day for “NFL” searches. The bump comes on the Monday after, and the Draft lifts the quiet off-season for a day or two.',
      lookAt: 'the small spikes right after each marker. They are small in points, but a smooth yearly curve cannot produce a bump that is one day wide, so Prophet models these dates as holidays.',
    },
    {
      id: 'week',
      title: 'Game days',
      say: 'Zoom into one season. Searches jump on game days: Sundays first, with smaller bumps on Monday and Thursday nights.',
      lookAt: 'the sawtooth: it repeats every week, but only while games are played. Before September and after February the week is flat.',
    },
    {
      id: 'yoy',
      title: 'Every year on top of each other',
      say: 'Put every NFL year, May to April, on one axis. The shape is almost the same every year: that repeating shape is the yearly seasonality Prophet will learn.',
      lookAt: 'the dashed average season, and how closely the highlighted seasons follow it.',
    },
    {
      id: 'level',
      title: 'The level changes',
      say: 'The average per NFL year shows what the shape does not: how the overall level of interest changes from year to year. That is the trend.',
      lookAt: 'the bars going up and down: the model needs a trend as well as seasonality. (The first and last bars cover only part of a year.)',
    },
    {
      id: 'blocks',
      title: 'From data to model',
      say: 'Everything at once: a trend, a yearly curve, a weekly pattern that depends on the season phase, and two big events. These are exactly Prophet’s building blocks.',
      lookAt: 'the Model page next, where the presenter adds these blocks one at a time and shows what each one does to the forecast.',
    },
  ],
}
