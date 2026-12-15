import type { PageText } from './types'

const FOLD: Record<string, string> = {
  ą: 'a',
  ć: 'c',
  ę: 'e',
  ł: 'l',
  ń: 'n',
  ó: 'o',
  ś: 's',
  ź: 'z',
  ż: 'z',
  ä: 'a',
  ö: 'o',
  ü: 'u',
  ß: 's',
  é: 'e',
  è: 'e',
  á: 'a',
  í: 'i',
  ú: 'u',
  č: 'c',
  š: 's',
  ž: 'z',
}

/**
 * Małe litery i usunięcie polskich znaków diakrytycznych BEZ zmiany długości tekstu,
 * żeby indeksy dopasowań wskazywały te same miejsca w tekście oryginalnym.
 */
export function fold(text: string): string {
  let out = ''
  for (const ch of text.toLowerCase()) out += FOLD[ch] ?? (ch.length === 1 ? ch : '?')
  return out
}

/** Składa strony w jeden tekst ze znacznikami stron, które model może wykorzystać. */
export function joinPages(pages: readonly PageText[]): string {
  return pages
    .filter((p) => p.text.trim().length > 0)
    .map((p) => `=== Strona ${p.page}${p.source === 'ocr' ? ' (OCR)' : ''} ===\n${p.text.trim()}`)
    .join('\n\n')
}
