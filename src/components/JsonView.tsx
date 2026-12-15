import { useMemo, type ReactNode } from 'react'

/**
 * Podświetlanie składni JSON jako elementy Reacta (bez dangerouslySetInnerHTML).
 * Wartości z dokumentu są zawsze renderowane jako tekst, więc nie da się nimi wstrzyknąć HTML.
 */
const TOKEN = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g

function highlight(json: string): ReactNode[] {
  const nodes: ReactNode[] = []
  let last = 0
  let key = 0
  for (const match of json.matchAll(TOKEN)) {
    if (match.index > last) nodes.push(json.slice(last, match.index))
    const [full, str, colon, literal, num] = match
    if (str !== undefined) {
      nodes.push(
        <span key={key++} className={colon ? 'j-key' : 'j-str'}>
          {str}
        </span>,
      )
      if (colon) nodes.push(colon)
    } else if (literal !== undefined) {
      nodes.push(
        <span key={key++} className="j-lit">
          {literal}
        </span>,
      )
    } else if (num !== undefined) {
      nodes.push(
        <span key={key++} className="j-num">
          {num}
        </span>,
      )
    }
    last = match.index + full.length
  }
  nodes.push(json.slice(last))
  return nodes
}

export function JsonView({ value }: { value: unknown }) {
  const json = useMemo(() => JSON.stringify(value, null, 2), [value])
  const nodes = useMemo(() => highlight(json), [json])
  return (
    <pre className="json" role="region" tabIndex={0} aria-label="Podgląd wyniku JSON">
      <code>{nodes}</code>
    </pre>
  )
}
