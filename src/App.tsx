import { useCallback, useRef, useState } from 'react'
import { ApiError } from './api/client'
import { Dropzone } from './components/Dropzone'
import { EmptyState } from './components/EmptyState'
import { ErrorState } from './components/ErrorState'
import { HistoryPanel } from './components/HistoryPanel'
import { PrivacyNote } from './components/PrivacyNote'
import { ProgressSteps } from './components/ProgressSteps'
import { ResultView } from './components/ResultView'
import { AnalysisError, analyzePdf } from './lib/analyze'
import { checkPdfFile } from './lib/file'
import {
  clearHistory,
  loadHistory,
  removeFromHistory,
  saveToHistory,
  type HistoryEntry,
} from './lib/history'
import { PdfReadError } from './lib/pdf'
import type { InsightResult } from './lib/schema'
import type { Progress } from './lib/types'

type State =
  | { status: 'idle'; fileError: string | null }
  | { status: 'working'; file: File; progress: Progress }
  | { status: 'error'; file: File; message: string; canRetry: boolean }
  | { status: 'done'; result: InsightResult; historyId: string | null }

const REPO_URL = import.meta.env.VITE_REPO_URL ?? 'https://github.com/RafalMiodowski/pdf-insight'
const SAMPLE_URL = `${import.meta.env.BASE_URL}sample/przykladowa-faktura.pdf`

function errorMessage(error: unknown): { message: string; canRetry: boolean } {
  if (error instanceof PdfReadError) return { message: error.message, canRetry: false }
  if (error instanceof AnalysisError) return { message: error.message, canRetry: true }
  if (error instanceof ApiError)
    return { message: error.message, canRetry: error.code !== 'NO_API_URL' && error.status !== 413 }
  return { message: 'Wystąpił nieoczekiwany błąd. Spróbuj ponownie.', canRetry: true }
}

export default function App() {
  const [state, setState] = useState<State>({ status: 'idle', fileError: null })
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory())
  // ref trzyma aktualną historię dla callbacków — zapis do localStorage nie może dziać się
  // wewnątrz funkcji aktualizującej stan (StrictMode wywołuje ją dwukrotnie)
  const historyRef = useRef(history)
  const abortRef = useRef<AbortController | null>(null)

  const commitHistory = useCallback((next: HistoryEntry[]) => {
    historyRef.current = next
    setHistory(next)
  }, [])

  const run = useCallback(
    async (file: File) => {
      const check = await checkPdfFile(file)
      if (!check.ok) {
        setState({ status: 'idle', fileError: check.message })
        return
      }
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller
      setState({ status: 'working', file, progress: { step: 'read', detail: 'Przygotowanie…' } })
      try {
        const result = await analyzePdf(
          file,
          (progress) => {
            if (!controller.signal.aborted) setState({ status: 'working', file, progress })
          },
          controller.signal,
        )
        if (controller.signal.aborted) return
        const next = saveToHistory(result, historyRef.current)
        commitHistory(next)
        setState({ status: 'done', result, historyId: next[0]?.id ?? null })
      } catch (error) {
        if (controller.signal.aborted) return
        setState({ status: 'error', file, ...errorMessage(error) })
      }
    },
    [commitHistory],
  )

  const loadSample = useCallback(async () => {
    try {
      const response = await fetch(SAMPLE_URL)
      if (!response.ok) throw new Error('sample')
      const blob = await response.blob()
      await run(new File([blob], 'przykladowa-faktura.pdf', { type: 'application/pdf' }))
    } catch {
      setState({ status: 'idle', fileError: 'Nie udało się pobrać przykładowego pliku.' })
    }
  }, [run])

  const reset = () => {
    abortRef.current?.abort()
    setState({ status: 'idle', fileError: null })
  }

  return (
    <div className="app">
      <a href="#main" className="skip-link">
        Przejdź do treści
      </a>
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            PI
          </span>
          <div>
            <p className="brand-name">PDF Insight</p>
            <p className="brand-tag">Podsumowanie i dane z dokumentu PDF w kilka sekund</p>
          </div>
        </div>
        <a className="btn btn-ghost" href={REPO_URL} target="_blank" rel="noreferrer noopener">
          Kod na GitHubie
        </a>
      </header>

      <div className="layout">
        <main id="main" className="main" tabIndex={-1}>
          {state.status === 'idle' && (
            <>
              <section className="hero">
                <h1>Wgraj PDF — dostaniesz podsumowanie i uporządkowane dane</h1>
                <p className="lead">
                  Umowy, faktury, oferty i raporty. Wynik możesz przejrzeć i pobrać jako plik JSON.
                </p>
              </section>
              <Dropzone
                onFile={(f) => void run(f)}
                onSample={() => void loadSample()}
                error={state.fileError}
              />
              <PrivacyNote />
              <EmptyState />
            </>
          )}

          {state.status === 'working' && (
            <ProgressSteps
              key={state.file.name + state.file.lastModified}
              fileName={state.file.name}
              progress={state.progress}
              onCancel={reset}
            />
          )}

          {state.status === 'error' && (
            <ErrorState
              message={state.message}
              canRetry={state.canRetry}
              onRetry={() => void run(state.file)}
              onReset={reset}
            />
          )}

          {state.status === 'done' && <ResultView result={state.result} onReset={reset} />}
        </main>

        <aside className="sidebar">
          <HistoryPanel
            entries={history}
            activeId={state.status === 'done' ? state.historyId : null}
            onOpen={(entry) =>
              setState({ status: 'done', result: entry.result, historyId: entry.id })
            }
            onRemove={(id) => commitHistory(removeFromHistory(id, historyRef.current))}
            onClear={() => {
              clearHistory()
              commitHistory([])
            }}
          />
        </aside>
      </div>

      <footer className="footer">
        <p>
          PDF Insight · zadanie rekrutacyjne · Rafał Miodowski · <a href={REPO_URL}>repozytorium</a>
        </p>
      </footer>
    </div>
  )
}
