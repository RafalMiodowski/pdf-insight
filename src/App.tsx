import { useCallback, useRef, useState } from 'react'
import { ApiError } from './api/client'
import { Dropzone } from './components/Dropzone'
import { ErrorState } from './components/ErrorState'
import { Logo } from './components/Logo'
import { ProgressSteps } from './components/ProgressSteps'
import { RecentList } from './components/RecentList'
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
const PROVIDER = import.meta.env.VITE_AI_PROVIDER_LABEL ?? 'Google Gemini'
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
    window.scrollTo({ top: 0 })
  }

  return (
    <div className="app">
      <a href="#main" className="skip-link">
        Przejdź do treści
      </a>
      <header className="topbar">
        <button
          type="button"
          className="home-link"
          onClick={reset}
          aria-label="PDF Insight, strona główna"
        >
          <Logo />
        </button>
        <a className="topbar-link" href={REPO_URL} target="_blank" rel="noreferrer noopener">
          GitHub
        </a>
      </header>

      <main id="main" className="main" tabIndex={-1}>
        {state.status === 'idle' && (
          <>
            <section className="hero">
              <h1>Dokument w pigułce.</h1>
              <p className="lead">
                Wgraj PDF, a w kilka sekund zobaczysz streszczenie, kwoty, terminy i strony
                dokumentu. Wynik pobierzesz jako JSON.
              </p>
            </section>
            <Dropzone onFile={(f) => void run(f)} error={state.fileError} />
            <div className="below-drop">
              <button type="button" className="btn-text" onClick={() => void loadSample()}>
                Nie masz pliku? Użyj przykładowej faktury
              </button>
            </div>
            <p className="privacy">
              Plik jest odczytywany w Twojej przeglądarce. Do analizy przesyłany jest wyłącznie
              tekst, który trafia do zewnętrznego modelu językowego ({PROVIDER}) i nie jest przez
              nas przechowywany. Nie przesyłaj dokumentów z danymi wrażliwymi.
            </p>
            <ul className="features">
              <li>
                <h2>Umowy, faktury, oferty, raporty</h2>
                <p>
                  Rozpoznaje typ dokumentu, strony, kwoty w różnych walutach i kluczowe terminy.
                </p>
              </li>
              <li>
                <h2>Także skany</h2>
                <p>
                  Strony bez warstwy tekstowej są odczytywane przez OCR bezpośrednio w przeglądarce.
                </p>
              </li>
              <li>
                <h2>Sprawdzone z dokumentem</h2>
                <p>
                  Każda kwota i data jest porównywana z treścią pliku. Od razu widać, co wymaga
                  uwagi.
                </p>
              </li>
            </ul>
            <RecentList
              entries={history}
              onOpen={(entry) =>
                setState({ status: 'done', result: entry.result, historyId: entry.id })
              }
              onRemove={(id) => commitHistory(removeFromHistory(id, historyRef.current))}
              onClear={() => {
                clearHistory()
                commitHistory([])
              }}
            />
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

      <footer className="footer">
        <span>PDF Insight</span>
        <span>Rafał Miodowski, 2026</span>
      </footer>
    </div>
  )
}
