import { formatDateTime, TYPE_LABELS } from '../lib/format'
import type { HistoryEntry } from '../lib/history'

interface Props {
  entries: readonly HistoryEntry[]
  onOpen: (entry: HistoryEntry) => void
  onRemove: (id: string) => void
  onClear: () => void
}

export function RecentList({ entries, onOpen, onRemove, onClear }: Props) {
  if (entries.length === 0) return null
  return (
    <section className="recent" aria-labelledby="recent-title">
      <div className="section-head">
        <h2 id="recent-title" className="label">
          Ostatnie dokumenty
        </h2>
        <button type="button" className="btn-text" onClick={onClear}>
          Wyczyść historię
        </button>
      </div>
      <ul className="recent-list">
        {entries.map((entry) => (
          <li key={entry.id}>
            <button type="button" className="recent-item" onClick={() => onOpen(entry)}>
              <span className="recent-name">
                {entry.result.document.title ?? entry.result.document.fileName}
              </span>
              <span className="recent-meta">
                {TYPE_LABELS[entry.result.document.type]} · {formatDateTime(entry.savedAt)}
              </span>
            </button>
            <button
              type="button"
              className="recent-remove"
              aria-label={`Usuń z historii: ${entry.result.document.fileName}`}
              onClick={() => onRemove(entry.id)}
            >
              Usuń
            </button>
          </li>
        ))}
      </ul>
      <p className="fineprint">Historia jest zapisana tylko w tej przeglądarce.</p>
    </section>
  )
}
