import type { AiResponse } from './schema'
import { fold, joinPages } from './text'
import type { PageText } from './types'

/** Do tej długości dokument idzie do modelu w jednym zapytaniu (~10 tys. tokenów). */
export const SINGLE_REQUEST_LIMIT = 40_000
/** Rozmiar fragmentu przy dokumentach dłuższych niż limit. */
export const CHUNK_SIZE = 30_000

/**
 * Dzieli dokument na fragmenty po granicach stron. Strona dłuższa niż CHUNK_SIZE
 * jest cięta na akapitach. Każdy fragment zachowuje znaczniki „=== Strona N ===”.
 */
export function splitIntoChunks(pages: readonly PageText[], chunkSize = CHUNK_SIZE): string[] {
  const whole = joinPages(pages)
  if (whole.length <= Math.max(chunkSize, SINGLE_REQUEST_LIMIT)) return [whole]

  const blocks: string[] = []
  for (const page of pages) {
    const block = joinPages([page])
    if (block.length === 0) continue
    if (block.length <= chunkSize) {
      blocks.push(block)
      continue
    }
    const header = `=== Strona ${page.page} (cd.) ===\n`
    const pieceSize = chunkSize - header.length - 1
    let current = ''
    const flush = () => {
      if (current.trim().length > 0) blocks.push(current)
      current = header
    }
    for (const paragraph of block.split(/\n+/)) {
      // pojedynczy akapit dłuższy niż fragment — tniemy go na kawałki
      for (let i = 0; i < paragraph.length; i += pieceSize) {
        const piece = paragraph.slice(i, i + pieceSize)
        if (current.length + piece.length + 1 > chunkSize) flush()
        current += `${piece}\n`
      }
    }
    if (current.trim().length > header.trim().length) blocks.push(current)
  }

  const chunks: string[] = []
  let current = ''
  for (const block of blocks) {
    if (current.length + block.length + 2 > chunkSize && current.length > 0) {
      chunks.push(current)
      current = ''
    }
    current += (current ? '\n\n' : '') + block
  }
  if (current.length > 0) chunks.push(current)
  return chunks
}

function uniqueBy<T>(items: readonly T[], key: (item: T) => string): T[] {
  const seen = new Set<string>()
  return items.filter((item) => {
    const k = key(item)
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

const nameKey = (s: string) =>
  fold(s)
    .replace(/[^a-z0-9?]+/g, ' ')
    .trim()

/**
 * Łączy wyniki fragmentów deterministycznie (bez AI): encje, kwoty i daty to suma
 * bez duplikatów. Pola opisowe (podsumowanie, punkty, słowa kluczowe) składa model w kroku „merge”.
 */
export function mergeStructured(
  partials: readonly AiResponse[],
): Pick<AiResponse, 'entities' | 'amounts' | 'dates' | 'warnings'> {
  return {
    entities: {
      organizations: uniqueBy(
        partials.flatMap((p) => p.entities.organizations),
        nameKey,
      ),
      people: uniqueBy(
        partials.flatMap((p) => p.entities.people),
        nameKey,
      ),
    },
    amounts: uniqueBy(
      partials.flatMap((p) => p.amounts),
      (a) => `${a.value}|${a.currency}|${nameKey(a.context)}`,
    ),
    dates: uniqueBy(
      partials.flatMap((p) => p.dates),
      (d) => `${d.date}|${nameKey(d.context)}`,
    ),
    warnings: uniqueBy(
      partials.flatMap((p) => p.warnings),
      (w) => w,
    ),
  }
}

/** Wejście dla kroku „merge”: tylko pola opisowe fragmentów, nie cały tekst. */
export function buildMergeInput(partials: readonly AiResponse[]): string {
  return JSON.stringify(
    partials.map((p, i) => ({
      fragment: i + 1,
      document: p.document,
      summarySentences: p.summarySentences,
      keyPoints: p.keyPoints,
      keywords: p.keywords,
    })),
    null,
    1,
  )
}
