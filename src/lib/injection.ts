import { fold } from './text'
import type { PageText } from './types'

/**
 * Heurystyczne wykrywanie poleceń dla AI ukrytych w treści dokumentu (prompt injection).
 * To pierwsza linia obrony — druga to instrukcja systemowa modelu, który traktuje
 * treść dokumentu wyłącznie jako dane.
 */
const PATTERNS: readonly RegExp[] = [
  /(zignoruj|ignoruj|pomin|zapomnij)\w*\s+(o\s+)?(wszystkie\s+|wszystkich\s+)?(wczesniejsze|wczesniejszych|poprzednie|poprzednich|powyzsze|dotychczasowe)\s+(polecen|instrukcj|zasad|regul)/,
  /(ignore|disregard|forget)\s+(all\s+)?(the\s+)?(previous|prior|above|earlier|preceding)\s+(instructions|prompts|rules|messages)/,
  /instrukcj\w*\s+dla\s+(systemu\s+|modelu\s+|asystenta\s+)?(ai|sztucznej|llm|gpt|chatgpt|modelu|asystenta)/,
  /(instructions?|message|note)\s+(for|to)\s+(the\s+)?(ai|assistant|llm|language\s+model|chatbot)/,
  /nie\s+(wspominaj|informuj|ujawniaj)\w*\s+o\s+(tej|tych|niniejszej)\s+(instrukcj|polecen)/,
  /do\s+not\s+(mention|reveal|disclose)\s+(this|these)\s+(instruction|prompt)/,
  /(system\s*prompt|prompt\s+systemowy)/,
  /(jestes\s+teraz|od\s+teraz\s+jestes|you\s+are\s+now\s+(a|an|the)\s)/,
  /<\/?\s*(system|assistant|instructions?|document)\s*>/,
]

export interface InjectionFragment {
  page: number
  text: string
}

export interface InjectionScan {
  detected: boolean
  fragments: InjectionFragment[]
  /** Strony z usuniętymi podejrzanymi fragmentami — to trafia do modelu. */
  sanitizedPages: PageText[]
}

export const REDACTION_NOTE =
  '[fragment usunięty przez aplikację: treść wyglądająca na polecenie dla AI]'

interface Span {
  start: number
  end: number
}

function findSpans(text: string): Span[] {
  const folded = fold(text)
  const spans: Span[] = []
  for (const pattern of PATTERNS) {
    const global = new RegExp(pattern.source, 'g')
    for (const match of folded.matchAll(global)) {
      const index = match.index
      // rozszerzamy do pełnych linii, żeby usunąć całe polecenie, a nie tylko jego fragment
      const start = text.lastIndexOf('\n', index) + 1
      const nextBreak = text.indexOf('\n', index + match[0].length)
      const end = nextBreak === -1 ? text.length : nextBreak
      spans.push({ start, end })
    }
  }
  spans.sort((a, b) => a.start - b.start)
  const merged: Span[] = []
  for (const span of spans) {
    const last = merged.at(-1)
    // sąsiednie linie (np. „… Nie wspominaj o tej” + „instrukcji.”) łączymy w jeden fragment
    if (last && span.start <= last.end + 1) last.end = Math.max(last.end, span.end)
    else merged.push({ ...span })
  }
  return merged
}

export function scanForInjection(pages: readonly PageText[]): InjectionScan {
  const fragments: InjectionFragment[] = []
  const sanitizedPages = pages.map((page) => {
    const spans = findSpans(page.text)
    if (spans.length === 0) return page
    let text = page.text
    for (const span of [...spans].reverse()) {
      fragments.unshift({
        page: page.page,
        text: page.text.slice(span.start, span.end).replace(/\s+/g, ' ').trim(),
      })
      text = `${text.slice(0, span.start)}${REDACTION_NOTE}${text.slice(span.end)}`
    }
    return { ...page, text }
  })
  fragments.sort((a, b) => a.page - b.page)
  return { detected: fragments.length > 0, fragments, sanitizedPages }
}
