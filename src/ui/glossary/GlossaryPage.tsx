import { useEffect, useMemo, useState } from 'react'
import { GLOSSARY, GLOSSARY_GROUPS, GLOSSARY_INTRO, type GlossaryEntry } from '../../content/glossary'
import { href } from '../routes'
import './glossary.css'

const ALL = GLOSSARY_GROUPS.flatMap((g) => g.entries)

/** Every word typed must appear in the entry's name, definition or Prophet name. */
function matches(e: GlossaryEntry, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const text = [e.name, GLOSSARY[e.id], e.prophet ?? ''].join(' ').toLowerCase()
  return words.every((w) => text.includes(w))
}

/** The Glossary: every term the app uses, searchable, with its Prophet name and where to try it. Deep link: #/glossary/<term>. */
export function GlossaryPage({ param }: { param?: string }) {
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState<string | null>(null)
  const target = ALL.find((e) => e.id === param)

  // A deep link clears the filters (so the entry is listed), then scrolls to it; the entry stays highlighted.
  const [linked, setLinked] = useState(param)
  if (param !== linked) {
    setLinked(param)
    setQuery('')
    setGroup(null)
  }
  useEffect(() => {
    if (!target) return
    const t = window.setTimeout(() => document.getElementById(`term-${target.id}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 50)
    return () => window.clearTimeout(t)
  }, [target])

  const groups = useMemo(
    () => GLOSSARY_GROUPS.filter((g) => !group || g.title === group).map((g) => ({ ...g, entries: g.entries.filter((e) => matches(e, query)) })).filter((g) => g.entries.length),
    [query, group],
  )
  const shown = groups.reduce((n, g) => n + g.entries.length, 0)

  return (
    <div className="glossary">
      <header className="gl-head card">
        <h2>Glossary</h2>
        <p className="muted">{GLOSSARY_INTRO}</p>
        <input type="search" className="gl-search" placeholder="Search terms, e.g. “prior”, “weekly” or “changepoint_range”…" aria-label="Search the glossary" value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className="gl-chips" role="group" aria-label="Filter by topic">
          <button className={'gl-chip' + (group === null ? ' on' : '')} aria-pressed={group === null} onClick={() => setGroup(null)}>
            All
          </button>
          {GLOSSARY_GROUPS.map((g) => (
            <button key={g.title} className={'gl-chip' + (group === g.title ? ' on' : '')} aria-pressed={group === g.title} onClick={() => setGroup(group === g.title ? null : g.title)}>
              {g.title}
            </button>
          ))}
        </div>
        <p className="muted small gl-count" aria-live="polite">
          {shown} of {ALL.length} terms
        </p>
      </header>

      {!shown && <p className="card gl-empty">Nothing matches. Try a shorter search or clear the topic filter.</p>}

      {groups.map((g) => (
        <section key={g.title} className="gl-group" aria-label={g.title}>
          <h3 className="section-title">{g.title}</h3>
          <div className="gl-cards">
            {g.entries.map((e) => (
              <article key={e.id} id={`term-${e.id}`} className={'card gl-card' + (e.id === target?.id ? ' gl-highlight' : '')}>
                <h4>
                  <a href={href('glossary', e.id)} className="gl-anchor">
                    {e.name}
                  </a>
                </h4>
                <p>{GLOSSARY[e.id]}</p>
                {e.prophet && (
                  <p className="gl-prophet small">
                    <span className="muted">In Prophet:</span> <code>{e.prophet}</code>
                  </p>
                )}
                {e.seeAlso && (
                  <p className="gl-see small">
                    <span className="muted">Try it:</span>{' '}
                    {e.seeAlso.map(([label, route, p]) => (
                      <a key={label + (p ?? '')} className="gl-link" href={href(route, p)}>
                        {label} →
                      </a>
                    ))}
                  </p>
                )}
              </article>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
