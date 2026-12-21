import { useEffect, useState } from 'react'

// Hash routing (#/model, #/data), so deep links work on GitHub Pages without server rewrites.
export const ROUTES = [
  { id: 'home', label: 'Home' },
  { id: 'model', label: 'Model' },
  { id: 'setups', label: 'Setups' },
  { id: 'blocks', label: 'Building blocks' },
  { id: 'compare', label: 'A/B compare' },
  { id: 'data', label: 'Data' },
  { id: 'glossary', label: 'Glossary' },
] as const

export type RouteId = (typeof ROUTES)[number]['id']

export interface Route {
  id: RouteId
  /** Second path segment, e.g. a setup id. */
  param?: string
}

export function parseRoute(hash: string): Route {
  const [first, second] = hash.replace(/^#\/?/, '').split('/')
  const id = ROUTES.find((r) => r.id === first)?.id ?? 'home'
  return second ? { id, param: decodeURIComponent(second) } : { id }
}

export const href = (id: RouteId, param?: string) => `#/${id}${param ? `/${encodeURIComponent(param)}` : ''}`

/** Deep link to the A/B compare page with setup `aN` as A and setup `bN` as B. */
export const compareHref = (aN: number, bN: number) => href('compare', `${aN}-vs-${bN}`)

export function useRoute(): [Route, (id: RouteId) => void] {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash))
  useEffect(() => {
    const onChange = () => setRoute(parseRoute(window.location.hash))
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return [route, (id) => (window.location.hash = `/${id}`)]
}
