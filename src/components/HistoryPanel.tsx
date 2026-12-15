import { formatDateTime, TYPE_LABELS } from '../lib/format'
import type { HistoryEntry } from '../lib/history'

interface Props {
  entries: readonly HistoryEntry[]
  activeId: string | null
  onOpen: (entry: HistoryEntry) => void
  onRemove: (id: string) => void
  onClear: () => void
}

export function HistoryPanel({ entries, activeId, onOpen, onRemove, onClear }: Props) {
  return (
    <section className="card history" aria-labelledby="history-title">
      <div className="card-head">
        <h2 id="history-title" className="card-title">
          Ostatnie analizy
        </h2>
        {entries.length > 0 && (
          <button type="button" className="btn btn-link" onClick={onClear}>
            Wyczyść
          </button>
        )}
      </div>
      {entries.length === 0 ? (
        <p className="muted">
          Tu pojawią się wyniki Twoich analiz. Są zapisywane tylko w tej przeglądarce.
        </p>
      ) : (
        <ul className="history-list">
          {entries.map((entry) => (
            <li key={entry.id} className={entry.id === activeId ? 'is-active' : undefined}>
              <button type="button" className="history-item" onClick={() => onOpen(entry)}>
                <span className="history-name">
                  {entry.result.document.title ?? entry.result.document.fileName}
                </span>
                <span className="history-meta">
                  {TYPE_LABELS[entry.result.document.type]} · {formatDateTime(entry.savedAt)}
                </span>
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-label={`Usuń z historii: ${entry.result.document.fileName}`}
                onClick={() => onRemove(entry.id)}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
