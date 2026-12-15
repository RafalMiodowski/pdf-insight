import { useEffect, useState } from 'react'
import type { Progress } from '../lib/types'

const STEPS = ['Wgranie pliku', 'Odczyt tekstu', 'Analiza treści', 'Wynik'] as const

function stepIndex(progress: Progress): number {
  switch (progress.step) {
    case 'read':
    case 'ocr':
      return 1
    case 'analyze':
    case 'verify':
      return 2
    case 'done':
      return 3
  }
}

interface Props {
  fileName: string
  progress: Progress
  onCancel: () => void
}

export function ProgressSteps({ fileName, progress, onCancel }: Props) {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const started = Date.now()
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 250)
    return () => clearInterval(timer)
  }, [])

  const current = stepIndex(progress)
  return (
    <section className="progress" aria-labelledby="progress-title" aria-busy="true">
      <p className="eyebrow">Analiza w toku · {seconds} s</p>
      <h1 id="progress-title" className="progress-title">
        {fileName}
      </h1>
      <div className="track" aria-hidden="true">
        <span style={{ width: `${((current + 0.6) / STEPS.length) * 100}%` }} />
      </div>
      <ol className="steps">
        {STEPS.map((label, i) => {
          const state = i < current ? 'done' : i === current ? 'active' : 'todo'
          return (
            <li
              key={label}
              className={`step is-${state}`}
              aria-current={state === 'active' ? 'step' : undefined}
            >
              <span className="step-mark" aria-hidden="true" />
              <span className="step-label">{label}</span>
              {state === 'active' && (
                <span className="step-detail" aria-live="polite">
                  {progress.detail}
                </span>
              )}
            </li>
          )
        })}
      </ol>
      <button type="button" className="btn btn-quiet" onClick={onCancel}>
        Anuluj
      </button>
    </section>
  )
}
