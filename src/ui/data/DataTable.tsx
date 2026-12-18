import { useMemo, useState } from 'react'
import { DATA_ABOUT, DATA_TEXT } from '../../content/data'
import { fromDay, toDay } from '../../sim/data'
import { eventsBetween, formatValue, toCsv, weekdayOf } from '../../sim/explore'
import { phaseOf, PHASE_LABEL, SEASONS } from '../../sim/nfl/calendar'
import type { Series } from '../../sim/types'
import { formatDay } from '../charts/scale'

const PAGE_ROWS = 50

/** The daily rows of the selected range, 50 per page, plus a CSV download of the whole range. */
export function DataTable({ series: s, from, to }: { series: Series; from: number; to: number }) {
  const rows = useMemo(() => {
    const out: number[] = []
    for (let i = 0; i < s.day.length; i++) if (s.day[i] >= from && s.day[i] <= to) out.push(i)
    return out
  }, [s, from, to])
  const eventName = useMemo(() => new Map(eventsBetween(from, to).map((e) => [e.day, e.label])), [from, to])
  const [page, setPage] = useState(0)
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_ROWS))
  const p = Math.min(page, pages - 1)

  const download = () => {
    const blob = new Blob([toCsv(s, from, to, (ph) => PHASE_LABEL[ph])], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = Object.assign(document.createElement('a'), { href: url, download: `nfl_search_interest_${fromDay(from)}_to_${fromDay(to)}.csv` })
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <>
      <div className="table-head">
        <p className="data-lead">{DATA_TEXT.tableLead}</p>
        <button className="btn primary" onClick={download} disabled={!rows.length}>
          ⬇ Download {rows.length.toLocaleString('en-US')} rows as CSV
        </button>
      </div>
      <table className="data-table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Day</th>
            <th className="num">Search interest</th>
            <th>NFL phase</th>
            <th>Event</th>
          </tr>
        </thead>
        <tbody>
          {rows.slice(p * PAGE_ROWS, (p + 1) * PAGE_ROWS).map((i) => (
            <tr key={i}>
              <td>{s.ds[i]}</td>
              <td className="muted">{weekdayOf(s.day[i]).slice(0, 3)}</td>
              <td className="num">{formatValue(s.y[i])}</td>
              <td className={'phase-cell ' + phaseOf(s.day[i])}>{PHASE_LABEL[phaseOf(s.day[i])]}</td>
              <td>{eventName.get(s.day[i]) ?? ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="pager">
        <button className="btn small" disabled={p === 0} onClick={() => setPage(0)} aria-label="First page">
          ⏮
        </button>
        <button className="btn small" disabled={p === 0} onClick={() => setPage(p - 1)} aria-label="Previous page">
          ◀
        </button>
        <span className="muted small">
          Rows {rows.length ? p * PAGE_ROWS + 1 : 0}–{Math.min(rows.length, (p + 1) * PAGE_ROWS)} of {rows.length.toLocaleString('en-US')} · page {p + 1} of {pages}
        </span>
        <button className="btn small" disabled={p >= pages - 1} onClick={() => setPage(p + 1)} aria-label="Next page">
          ▶
        </button>
        <button className="btn small" disabled={p >= pages - 1} onClick={() => setPage(pages - 1)} aria-label="Last page">
          ⏭
        </button>
      </div>
    </>
  )
}

/** Where the data comes from, what its scale means, and the NFL calendar the app uses. */
export function About() {
  return (
    <div className="about">
      <h3>{DATA_ABOUT.title}</h3>
      <p>{DATA_ABOUT.source}</p>
      <dl className="about-points">
        {DATA_ABOUT.points.map(([term, text]) => (
          <div key={term}>
            <dt>{term}</dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
      <h3>{DATA_ABOUT.calendarTitle}</h3>
      <p>{DATA_ABOUT.calendarLead}</p>
      <div className="table-scroll">
        <table className="data-table calendar-table">
          <thead>
            <tr>
              <th>Season</th>
              <th>Draft</th>
              <th>Preseason</th>
              <th>Regular season</th>
              <th>Playoffs</th>
              <th>Super Bowl</th>
            </tr>
          </thead>
          <tbody>
            {SEASONS.map((s) => (
              <tr key={s.season}>
                <td>{s.season}</td>
                <td>{short(s.draft)}</td>
                <td>{short(s.preseason)}</td>
                <td>{short(s.regular)}</td>
                <td>{short(s.postseason)}</td>
                <td>
                  {short(s.superBowl)} <span className="muted">· {s.superBowlName.replace('Super Bowl ', '')}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

const short = (iso: string) => formatDay(toDay(iso))
