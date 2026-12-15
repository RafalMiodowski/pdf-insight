import { useEffect, useState } from 'react'
import type { Progress } from '../lib/types'

const STEPS = [
  { key: 'upload', label: 'Wgranie PDF' },
  { key: 'read', label: 'Odczyt tekstu' },
  { key: 'analyze', label: 'Analiza AI' },
  { key: 'done', label: 'Wynik' },
] as const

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
    <section className="card progress-card" aria-labelledby="progress-title" aria-busy="true">
      <div className="progress-head">
        <h2 id="progress-title" className="card-title">
          Analizuję <span className="file-name">{fileName}</span>
        </h2>
        <span className="timer" aria-label={`Czas: ${seconds} sekund`}>
          {seconds} s
        </span>
      </div>
      <ol className="steps">
        {STEPS.map((step, i) => {
          const state = i < current ? 'done' : i === current ? 'active' : 'todo'
          return (
            <li
              key={step.key}
              className={`step step-${state}`}
              aria-current={state === 'active' ? 'step' : undefined}
            >
              <span className="step-dot" aria-hidden="true">
                {state === 'done' ? '✓' : i + 1}
              </span>
              <span className="step-label">{step.label}</span>
            </li>
          )
        })}
      </ol>
      <div className="progress-bar" aria-hidden="true">
        <span style={{ width: `${((current + 0.5) / STEPS.length) * 100}%` }} />
      </div>
      <p className="progress-detail" aria-live="polite">
        {progress.detail}
      </p>
      <button type="button" className="btn btn-ghost" onClick={onCancel}>
        Anuluj
      </button>
    </section>
  )
}
