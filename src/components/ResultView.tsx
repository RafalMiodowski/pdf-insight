import { useState } from 'react'
import { downloadJson } from '../lib/download'
import { formatAmount, formatDate, languageName, TYPE_LABELS } from '../lib/format'
import type { InsightResult } from '../lib/schema'
import { JsonView } from './JsonView'

interface Props {
  result: InsightResult
  onReset: () => void
}

type Tab = 'view' | 'json'

function Verified({ ok }: { ok: boolean | undefined }) {
  if (ok === undefined) return null
  return ok ? (
    <span className="badge badge-ok" title="Wartość występuje w tekście dokumentu">
      ✓ w tekście
    </span>
  ) : (
    <span
      className="badge badge-warn"
      title="Nie znaleziono tej wartości dosłownie w tekście — sprawdź ręcznie"
    >
      ? sprawdź
    </span>
  )
}

export function ResultView({ result, onReset }: Props) {
  const [tab, setTab] = useState<Tab>('view')
  const [copied, setCopied] = useState(false)
  const { document: doc, meta } = result
  const sortedDates = [...result.dates].sort((a, b) => a.date.localeCompare(b.date))

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(result, null, 2))
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  return (
    <section className="result" aria-labelledby="result-title">
      <header className="card result-head">
        <div className="result-title-row">
          <span className={`type-badge type-${doc.type}`}>{TYPE_LABELS[doc.type] ?? doc.type}</span>
          <h2 id="result-title" className="result-title">
            {doc.title ?? doc.fileName}
          </h2>
        </div>
        <dl className="facts">
          <div>
            <dt>Plik</dt>
            <dd className="file-name">{doc.fileName}</dd>
          </div>
          <div>
            <dt>Strony</dt>
            <dd>{doc.pages}</dd>
          </div>
          <div>
            <dt>Język</dt>
            <dd>{languageName(doc.language)}</dd>
          </div>
          <div>
            <dt>Data dokumentu</dt>
            <dd>{doc.date ? formatDate(doc.date) : '—'}</dd>
          </div>
          {meta && (
            <div>
              <dt>Czas analizy</dt>
              <dd>{(meta.durationMs / 1000).toFixed(1).replace('.', ',')} s</dd>
            </div>
          )}
        </dl>
        <div className="actions">
          <button type="button" className="btn btn-primary" onClick={() => downloadJson(result)}>
            Pobierz JSON
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => void copy()}>
            {copied ? 'Skopiowano ✓' : 'Kopiuj JSON'}
          </button>
          <button type="button" className="btn btn-ghost" onClick={onReset}>
            Nowa analiza
          </button>
        </div>
      </header>

      {meta && meta.warnings.length > 0 && (
        <aside
          className={`card notice${meta.injection.detected ? ' notice-danger' : ''}`}
          aria-label="Uwagi do analizy"
        >
          <h3 className="notice-title">
            {meta.injection.detected
              ? 'Ochrona przed manipulacją: wykryto ukryte polecenie dla AI'
              : 'Uwagi do analizy'}
          </h3>
          <ul>
            {meta.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
          {meta.injection.fragments.map((f) => (
            <blockquote key={`${f.page}-${f.text}`} className="quote">
              <span className="quote-page">str. {f.page}</span> „{f.text}”
            </blockquote>
          ))}
        </aside>
      )}

      <div className="tabs" role="tablist" aria-label="Widok wyniku">
        <button
          type="button"
          role="tab"
          id="tab-view"
          aria-selected={tab === 'view'}
          aria-controls="panel-view"
          className="tab"
          onClick={() => setTab('view')}
        >
          Wyniki
        </button>
        <button
          type="button"
          role="tab"
          id="tab-json"
          aria-selected={tab === 'json'}
          aria-controls="panel-json"
          className="tab"
          onClick={() => setTab('json')}
        >
          JSON
        </button>
      </div>

      {tab === 'json' ? (
        <div role="tabpanel" id="panel-json" aria-labelledby="tab-json" className="card">
          <JsonView value={result} />
        </div>
      ) : (
        <div role="tabpanel" id="panel-view" aria-labelledby="tab-view" className="grid">
          <article className="card span-2">
            <h3 className="card-title">Podsumowanie</h3>
            <p className="summary" lang={doc.language}>
              {result.summary}
            </p>
          </article>

          <article className="card">
            <h3 className="card-title">Najważniejsze punkty</h3>
            <ul className="points" lang={doc.language}>
              {result.keyPoints.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </article>

          <article className="card">
            <h3 className="card-title">Podmioty</h3>
            <h4 className="sub-title">Organizacje</h4>
            {result.entities.organizations.length === 0 ? (
              <p className="muted">Brak w dokumencie</p>
            ) : (
              <ul className="chips">
                {result.entities.organizations.map((o) => (
                  <li key={o} className="chip">
                    {o}
                  </li>
                ))}
              </ul>
            )}
            <h4 className="sub-title">Osoby</h4>
            {result.entities.people.length === 0 ? (
              <p className="muted">Brak w dokumencie</p>
            ) : (
              <ul className="chips">
                {result.entities.people.map((p) => (
                  <li key={p} className="chip chip-person">
                    {p}
                  </li>
                ))}
              </ul>
            )}
          </article>

          <article className="card span-2">
            <div className="card-head">
              <h3 className="card-title">Kwoty</h3>
              {meta && meta.verification.amounts.total > 0 && (
                <span className="stat">
                  potwierdzone w tekście: {meta.verification.amounts.verified}/
                  {meta.verification.amounts.total}
                </span>
              )}
            </div>
            {result.amounts.length === 0 ? (
              <p className="muted">Dokument nie zawiera kwot.</p>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th scope="col">Kwota</th>
                      <th scope="col" className="col-currency">
                        Waluta
                      </th>
                      <th scope="col">Kontekst</th>
                      <th scope="col">
                        <span className="visually-hidden">Weryfikacja</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.amounts.map((a, i) => (
                      <tr key={`${a.value}-${a.currency}-${i}`}>
                        <td className="num">{formatAmount(a.value, a.currency)}</td>
                        <td className="col-currency">
                          <code>{a.currency}</code>
                        </td>
                        <td>{a.context}</td>
                        <td>
                          <Verified ok={a.verified} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </article>

          <article className="card">
            <div className="card-head">
              <h3 className="card-title">Daty</h3>
              {meta && meta.verification.dates.total > 0 && (
                <span className="stat">
                  {meta.verification.dates.verified}/{meta.verification.dates.total} w tekście
                </span>
              )}
            </div>
            {sortedDates.length === 0 ? (
              <p className="muted">Dokument nie zawiera dat.</p>
            ) : (
              <ol className="timeline">
                {sortedDates.map((d, i) => (
                  <li key={`${d.date}-${i}`}>
                    <time dateTime={d.date}>{formatDate(d.date)}</time>
                    <span>{d.context}</span>
                    <Verified ok={d.verified} />
                  </li>
                ))}
              </ol>
            )}
          </article>

          <article className="card">
            <h3 className="card-title">Słowa kluczowe</h3>
            {result.keywords.length === 0 ? (
              <p className="muted">Brak</p>
            ) : (
              <ul className="chips">
                {result.keywords.map((k) => (
                  <li key={k} className="chip chip-keyword">
                    #{k}
                  </li>
                ))}
              </ul>
            )}
            {meta && (
              <p className="tech">
                Model: <code>{meta.model}</code> · fragmenty: {meta.chunks}
                {meta.ocrPages.length > 0 && <> · OCR: str. {meta.ocrPages.join(', ')}</>}
              </p>
            )}
          </article>
        </div>
      )}
    </section>
  )
}
