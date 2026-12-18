// Step-by-Step on the Model page: builds Prophet block by block (src/sim/tour.ts). Each step loads its config into the
// workspace; the bar shows the step's MAE against the previous step's (both fitted in the worker, so cached).
import { useEffect, useState } from 'react'
import { MODEL_STEPS, MODEL_TOUR } from '../../content/present'
import { fitProphet } from '../../sim/client'
import { configKey } from '../../sim/config'
import { TOUR_STEPS } from '../../sim/tour'
import type { Metrics, ProphetConfig } from '../../sim/types'
import { PresenterBar, PresenterStat } from './PresenterBar'

export function ModelTourBar({ step, go, config }: { step: number; go: (step: number) => void; config: ProphetConfig }) {
  const metrics = useStepMetrics(step)
  const text = MODEL_STEPS[step]
  const cur = step >= 0 ? metrics[TOUR_STEPS[step].id] : undefined
  const prev = step > 0 ? metrics[TOUR_STEPS[step - 1].id] : undefined
  const edited = step >= 0 && configKey(config) !== configKey(TOUR_STEPS[step].config)
  const delta = (k: 'mae' | 'eventMae' | 'trainMae') => (cur && prev ? cur[k]! - prev[k]! : undefined)

  return (
    <PresenterBar
      index={step}
      count={TOUR_STEPS.length}
      tour={MODEL_TOUR.name}
      title={text?.title}
      say={text ? text.say : MODEL_TOUR.start}
      lookAt={text?.lookAt}
      note={text ? edited && MODEL_TOUR.edited : MODEL_TOUR.startNote}
      stats={
        step >= 0 && (
          <>
            <PresenterStat label="MAE (unseen year)" value={cur?.mae} delta={delta('mae')} />
            <PresenterStat label="Event-days MAE" value={cur?.eventMae} delta={delta('eventMae')} />
            <PresenterStat label="Training MAE" value={cur?.trainMae} delta={delta('trainMae')} />
          </>
        )
      }
      go={go}
    />
  )
}

/** Metrics of this step and the one before, by step id. */
function useStepMetrics(step: number): Record<string, Metrics> {
  const [metrics, setMetrics] = useState<Record<string, Metrics>>({})
  useEffect(() => {
    for (const k of [step - 1, step]) {
      const s = TOUR_STEPS[k]
      if (!s || metrics[s.id]) continue
      fitProphet(s.config).then(
        (r) => setMetrics((m) => ({ ...m, [s.id]: r.metrics })),
        () => {
          /* the workspace shows fit errors */
        },
      )
    }
  }, [step, metrics])
  return metrics
}
