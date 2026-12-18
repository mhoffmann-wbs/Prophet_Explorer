import { useEffect, useRef } from 'react'

const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))

/**
 * ◀ ▶ for the presenter: arrow keys, and PageUp / PageDown, which is what presentation clickers send. Home / End jump
 * to the first / last step. Keys typed into a form field (e.g. a slider moved with the arrow keys) are left alone.
 */
export function usePresenterKeys(enabled: boolean, keys: { prev: () => void; next: () => void; first?: () => void; last?: () => void }) {
  const handlers = useRef(keys)
  useEffect(() => {
    handlers.current = keys
  })
  useEffect(() => {
    if (!enabled) return
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || typing(e.target)) return
      const h = handlers.current
      if (e.key === 'ArrowRight' || e.key === 'PageDown') h.next()
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') h.prev()
      else if (e.key === 'Home' && h.first) h.first()
      else if (e.key === 'End' && h.last) h.last()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [enabled])
}
