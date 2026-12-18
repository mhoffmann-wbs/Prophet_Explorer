import { useEffect, useState } from 'react'
import { fitProphet } from '../../sim/client'
import { DEFAULT_CONFIG } from '../../sim/config'
import type { FitResult } from '../../sim/types'

/** Temporary (until M4): fits the default model in the worker and shows the headline numbers. */
export function EngineCheck() {
  const [result, setResult] = useState<FitResult>()
  const [error, setError] = useState<string>()
  useEffect(() => {
    fitProphet(DEFAULT_CONFIG).then(setResult, (e: Error) => setError(e.message))
  }, [])
  if (error) return <p className="muted">Engine error: {error}</p>
  if (!result) return <p className="muted">Fitting the default model…</p>
  return (
    <p className="muted">
      Engine check: default model (yearly seasonality, 365 validation days) fitted in {result.fit.ms.toFixed(0)} ms,{' '}
      {result.fit.iterations} iterations. Validation MAE {result.metrics.mae!.toFixed(2)} (real Prophet: 7.37).
    </p>
  )
}
