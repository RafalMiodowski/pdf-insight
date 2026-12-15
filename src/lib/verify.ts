import { parseLocaleNumber } from './normalize'
import { fold } from './text'

/**
 * Weryfikacja przeciw halucynacjom: sprawdzamy, czy kwoty, daty i nazwy podane przez model
 * faktycznie występują w tekście dokumentu. Nie zmieniamy wyniku — oznaczamy pozycje,
 * których nie da się potwierdzić, żeby użytkownik wiedział, co sprawdzić ręcznie.
 */

const PL_MONTHS = [
  'stycznia',
  'lutego',
  'marca',
  'kwietnia',
  'maja',
  'czerwca',
  'lipca',
  'sierpnia',
  'wrzesnia',
  'pazdziernika',
  'listopada',
  'grudnia',
]
const EN_MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
]

const MULTIPLIERS: Record<string, number> = { tys: 1e3, mln: 1e6, mld: 1e9, k: 1e3, m: 1e6 }

/** Wszystkie liczby występujące w tekście (z uwzględnieniem „184 500,00” i „4,2 mln”). */
export function extractNumbers(text: string): number[] {
  const found: number[] = []
  // \s obejmuje też złamanie linii w PDF („295\n200,00 zł”); drugi przebieg łapie pojedyncze liczby,
  // gdyby pierwszy skleił dwie sąsiednie komórki tabeli
  const grouped =
    /(\d{1,3}(?:\s\d{3}(?!\d))+(?:[.,]\d+)?|\d+(?:[.,]\d+)*)(?:\s*(tys|mln|mld)\.?)?/gi
  const simple = /(\d+(?:[.,]\d+)?)(?:\s*(tys|mln|mld)\.?)?/gi
  for (const match of [...text.matchAll(grouped), ...text.matchAll(simple)]) {
    const value = parseLocaleNumber(match[1] ?? '')
    if (value === null) continue
    found.push(value)
    const unit = match[2]?.toLowerCase()
    if (unit && MULTIPLIERS[unit]) found.push(value * MULTIPLIERS[unit])
  }
  return found
}

function iso(y: string, m: number, d: string): string {
  return `${y}-${String(m).padStart(2, '0')}-${d.padStart(2, '0')}`
}

/** Wszystkie daty z tekstu w ISO 8601: 12.03.2026, 2026-03-12, 12 marca 2026, March 12, 2026. */
export function extractDates(text: string): Set<string> {
  const out = new Set<string>()
  const folded = fold(text)
  const monthIndex = (name: string) => {
    const pl = PL_MONTHS.indexOf(name)
    return pl >= 0 ? pl : EN_MONTHS.indexOf(name)
  }
  for (const [, d = '', mo = '', y = ''] of folded.matchAll(
    /\b(\d{1,2})[./](\d{1,2})[./](\d{4})\b/g,
  )) {
    out.add(iso(y, Number(mo), d))
  }
  for (const [, y = '', mo = '', d = ''] of folded.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) {
    out.add(`${y}-${mo}-${d}`)
  }
  for (const [, d = '', name = '', y = ''] of folded.matchAll(
    /\b(\d{1,2})\s+([a-z]+)\s+(\d{4})/g,
  )) {
    const idx = monthIndex(name)
    if (idx >= 0) out.add(iso(y, idx + 1, d))
  }
  for (const [, name = '', d = '', y = ''] of folded.matchAll(
    /\b([a-z]+)\s+(\d{1,2}),?\s+(\d{4})/g,
  )) {
    const idx = EN_MONTHS.indexOf(name)
    if (idx >= 0) out.add(iso(y, idx + 1, d))
  }
  return out
}

/**
 * Czy nazwa występuje w tekście. Polskie nazwiska się odmieniają („Annę Kowalczyk”),
 * więc porównujemy początki słów, a nie całe słowa.
 */
export function nameAppears(name: string, words: ReadonlySet<string>): boolean {
  const tokens = fold(name)
    .split(/[^a-z0-9?]+/)
    .filter((t) => t.length >= 3)
  if (tokens.length === 0) return true
  return tokens.every((token) => {
    const prefix = token.slice(0, Math.max(3, token.length - 3))
    for (const word of words) if (word.startsWith(prefix)) return true
    return false
  })
}

export interface Verifier {
  amount: (value: number) => boolean
  date: (isoDate: string) => boolean
  name: (name: string) => boolean
}

export function createVerifier(fullText: string): Verifier {
  const numbers = extractNumbers(fullText)
  const dates = extractDates(fullText)
  const words = new Set(
    fold(fullText)
      .split(/[^a-z0-9?]+/)
      .filter((w) => w.length > 0),
  )
  return {
    amount: (value) => numbers.some((n) => Math.abs(n - value) < 0.005),
    date: (isoDate) => dates.has(isoDate),
    name: (name) => nameAppears(name, words),
  }
}
