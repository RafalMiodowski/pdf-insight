import { useState, type ReactNode } from 'react'
import { downloadJson } from '../lib/download'
import { formatAmount, formatDate, languageName, TYPE_LABELS } from '../lib/format'
import type { InsightResult } from '../lib/schema'
import { JsonView } from './JsonView'

interface Props {
  result: InsightResult
  onReset: () => void
}

type Tab = 'overview' | 'json'

/** Kropka zgodności z dokumentem. Tekst dla czytników ekranu jest w elemencie ukrytym. */
function Check({ ok }: { ok: boolean | undefined }) {
  if (ok === undefined) return null
  return (
    <span
      className={`check ${ok ? 'is-ok' : 'is-warn'}`}
      title={
        ok
          ? 'Wartość występuje w dokumencie'
          : 'Nie znaleziono tej wartości w tekście. Sprawdź ręcznie.'
      }
    >
      <span className="visually-hidden">{ok ? 'zgodne z dokumentem' : 'do sprawdzenia'}</span>
    </span>
  )
}

function Block({
  title,
  aside,
  children,
}: {
  title: string
  aside?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="block">
      <div className="block-head">
        <h2 className="label">{title}</h2>
        {aside}
      </div>
      <div className="block-body">{children}</div>
    </section>
  )
}

export function ResultView({ result, onReset }: Props) {
  const [tab, setTab] = useState<Tab>('overview')
  const [copied, setCopied] = useState(false)
  const { document: doc, meta } = result
  const dates = [...result.dates].sort((a, b) => a.date.localeCompare(b.date))
  const people = result.entities.people.length + result.entities.organizations.length
  // ostrzeżenie o injection ma własny alert, więc nie powtarzamy go w uwagach
  const notes = (meta?.warnings ?? []).filter((w) => !w.startsWith('Dokument zawiera fragment'))

  const checked = meta ? meta.verification.amounts.total + meta.verification.dates.total : 0
  const confirmed = meta ? meta.verification.amounts.verified + meta.verification.dates.verified : 0
  const agreement = checked > 0 ? Math.round((confirmed / checked) * 100) : null

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(result, null, 2))
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  const facts = [
    TYPE_LABELS[doc.type] ?? doc.type,
    `${doc.pages} ${doc.pages === 1 ? 'strona' : doc.pages < 5 ? 'strony' : 'stron'}`,
    languageName(doc.language),
  ]
  if (doc.date) facts.push(formatDate(doc.date))

  return (
    <article className="result" aria-labelledby="result-title">
      <div className="toolbar">
        <button type="button" className="btn-back" onClick={onReset}>
          <span aria-hidden="true">←</span> Nowy dokument
        </button>
        <div className="toolbar-actions">
          <button type="button" className="btn btn-outline" onClick={() => void copy()}>
            {copied ? 'Skopiowano' : 'Kopiuj JSON'}
          </button>
          <button type="button" className="btn btn-primary" onClick={() => downloadJson(result)}>
            Pobierz JSON
          </button>
        </div>
      </div>

      <header className="doc-head">
        <p className="eyebrow">{facts.join(' · ')}</p>
        <h1 id="result-title" className="doc-title">
          {doc.title ?? doc.fileName}
        </h1>
        <p className="doc-file">{doc.fileName}</p>
      </header>

      {meta?.injection.detected && (
        <aside className="notice is-alert" aria-label="Zabezpieczenie">
          <p className="notice-title">Zablokowano ukryte polecenie w treści dokumentu</p>
          <p>
            Na str. {[...new Set(meta.injection.fragments.map((f) => f.page))].join(', ')}{' '}
            znaleziono tekst, który próbował wpłynąć na wynik analizy. Został pominięty.
          </p>
          <details className="notice-details">
            <summary>Pokaż zablokowany fragment</summary>
            {meta.injection.fragments.map((f) => (
              <blockquote key={`${f.page}-${f.text}`}>
                <span>str. {f.page}</span>
                {f.text}
              </blockquote>
            ))}
          </details>
        </aside>
      )}

      {notes.length > 0 && (
        <aside className="notice" aria-label="Uwagi do analizy">
          <p className="notice-title">Uwagi</p>
          <ul>
            {notes.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </aside>
      )}

      <dl className="stats">
        <div>
          <dt>Kwoty</dt>
          <dd>{result.amounts.length}</dd>
        </div>
        <div>
          <dt>Terminy</dt>
          <dd>{result.dates.length}</dd>
        </div>
        <div>
          <dt>Podmioty</dt>
          <dd>{people}</dd>
        </div>
        <div>
          <dt>Zgodność z dokumentem</dt>
          <dd>{agreement === null ? '—' : `${agreement}%`}</dd>
        </div>
      </dl>

      <div className="tabs" role="tablist" aria-label="Widok wyniku">
        <button
          type="button"
          role="tab"
          id="tab-overview"
          aria-selected={tab === 'overview'}
          aria-controls="panel-overview"
          className="tab"
          onClick={() => setTab('overview')}
        >
          Przegląd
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
        <div role="tabpanel" id="panel-json" aria-labelledby="tab-json" className="panel">
          <JsonView value={result} />
        </div>
      ) : (
        <div role="tabpanel" id="panel-overview" aria-labelledby="tab-overview" className="panel">
          <Block title="Streszczenie">
            <p className="summary" lang={doc.language}>
              {result.summary}
            </p>
          </Block>

          <Block title="Najważniejsze">
            <ol className="points" lang={doc.language}>
              {result.keyPoints.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ol>
          </Block>

          <Block
            title="Kwoty"
            aside={
              result.amounts.length > 0 && (
                <p className="legend">
                  <span className="check is-ok" aria-hidden="true" /> zgodne z dokumentem
                  <span className="check is-warn" aria-hidden="true" /> do sprawdzenia
                </p>
              )
            }
          >
            {result.amounts.length === 0 ? (
              <p className="empty">Dokument nie zawiera kwot.</p>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Opis</th>
                    <th scope="col" className="num">
                      Kwota
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {result.amounts.map((a, i) => (
                    <tr key={`${a.value}-${a.currency}-${i}`}>
                      <td>{a.context}</td>
                      <td className="num">
                        {formatAmount(a.value, a.currency)}
                        <Check ok={a.verified} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Block>

          <Block title="Terminy">
            {dates.length === 0 ? (
              <p className="empty">Dokument nie zawiera dat.</p>
            ) : (
              <ul className="rows">
                {dates.map((d, i) => (
                  <li key={`${d.date}-${i}`}>
                    <time dateTime={d.date}>{formatDate(d.date)}</time>
                    <span>{d.context}</span>
                    <Check ok={d.verified} />
                  </li>
                ))}
              </ul>
            )}
          </Block>

          <Block title="Podmioty">
            <div className="entities">
              <div>
                <h3 className="sublabel">Organizacje</h3>
                {result.entities.organizations.length === 0 ? (
                  <p className="empty">Brak</p>
                ) : (
                  <ul className="plain">
                    {result.entities.organizations.map((o) => (
                      <li key={o}>{o}</li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <h3 className="sublabel">Osoby</h3>
                {result.entities.people.length === 0 ? (
                  <p className="empty">Brak</p>
                ) : (
                  <ul className="plain">
                    {result.entities.people.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </Block>

          {result.keywords.length > 0 && (
            <Block title="Słowa kluczowe">
              <ul className="tags">
                {result.keywords.map((k) => (
                  <li key={k}>{k}</li>
                ))}
              </ul>
            </Block>
          )}

          {meta && (
            <p className="fineprint result-foot">
              Przeanalizowano w {(meta.durationMs / 1000).toFixed(1).replace('.', ',')} s
              {meta.chunks > 1 && <> · {meta.chunks} fragmenty</>}
              {meta.ocrPages.length > 0 && <> · OCR: str. {meta.ocrPages.join(', ')}</>}
            </p>
          )}
        </div>
      )}
    </article>
  )
}
