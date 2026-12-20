import { useEffect, useState } from 'react'
import { usePresenting } from './context'

/** Charts never get shorter than this, even on very small screens. */
const MIN_HEIGHT = 240

/**
 * Height for a page's main chart. Normally `normal`; in presenter mode it shrinks so that the chart fits
 * below the sticky Step-by-Step bar on one screen (e.g. a 1366×768 laptop on a projector), with `reserve`
 * CSS pixels left for the chart card's heading. Follows window resizes and the bar's height, which changes
 * with each step's narration.
 */
export function useStageHeight(normal: number, reserve = 90): number {
  const presenting = usePresenting()
  const [avail, setAvail] = useState<number>()

  useEffect(() => {
    if (!presenting) return
    const bar = document.querySelector<HTMLElement>('.presenter-bar')
    const measure = () => {
      // Presenter mode zooms the app (App.css); innerHeight is in screen pixels, the chart height in CSS pixels.
      const app = document.querySelector<HTMLElement>('.app')
      const zoom = (app && Number(getComputedStyle(app).zoom)) || 1
      setAvail(Math.floor(window.innerHeight / zoom - (bar?.offsetHeight ?? 0) - reserve))
    }
    measure()
    const ro = new ResizeObserver(measure)
    if (bar) ro.observe(bar)
    window.addEventListener('resize', measure)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [presenting, reserve])

  return presenting && avail !== undefined ? Math.max(MIN_HEIGHT, Math.min(normal, avail)) : normal
}
