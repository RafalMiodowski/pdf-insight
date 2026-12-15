/**
 * Deterministyczne poprawki formatu odpowiedzi modelu, zanim trafi do walidacji Zod.
 * Nie zgadujemy treści — zamieniamy tylko zapis (np. „zł” → „PLN”, „184 500,00” → 184500).
 */

const CURRENCY_ALIASES: Record<string, string> = {
  zł: 'PLN',
  zl: 'PLN',
  złotych: 'PLN',
  pln: 'PLN',
  '€': 'EUR',
  euro: 'EUR',
  eur: 'EUR',
  $: 'USD',
  usd: 'USD',
  '£': 'GBP',
  gbp: 'GBP',
}

/** Parsuje liczbę zapisaną po polsku lub po angielsku: „184 500,00”, „2 150”, „12,5”, „1,234.50”. */
export function parseLocaleNumber(raw: string): number | null {
  let s = raw.replace(/\s/g, '').replace(/(zł|pln|eur|usd|€|\$)/gi, '')
  if (!/^-?[\d.,]+$/.test(s)) return null
  const lastComma = s.lastIndexOf(',')
  const lastDot = s.lastIndexOf('.')
  if (lastComma > -1 && lastDot > -1) {
    // separator dziesiętny to ten, który występuje później
    s = lastComma > lastDot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '')
  } else if (lastComma > -1) {
    s = s.replace(',', '.')
  } else if ((s.match(/\./g) ?? []).length > 1) {
    s = s.replace(/\./g, '')
  }
  const value = Number(s)
  return Number.isFinite(value) ? value : null
}

export function normalizeCurrency(raw: string): string {
  const trimmed = raw.trim()
  return CURRENCY_ALIASES[trimmed.toLowerCase()] ?? trimmed.toUpperCase()
}

/** „12.03.2026” → „2026-03-12”. Inne zapisy zostawiamy walidacji. */
export function normalizeDate(raw: string): string {
  const m = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(raw.trim())
  if (!m) return raw.trim()
  const [, d = '', mo = '', y = ''] = m
  return `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Zwraca kopię surowej odpowiedzi z poprawionym zapisem pól. Typ wyniku nadal sprawdza Zod. */
export function coerceAiResponse(raw: unknown): unknown {
  if (!isRecord(raw)) return raw
  const out: Record<string, unknown> = { ...raw }

  if (isRecord(raw.document)) {
    const doc = { ...raw.document }
    if (typeof doc.language === 'string')
      doc.language = doc.language.trim().toLowerCase().slice(0, 2)
    if (typeof doc.type === 'string') doc.type = doc.type.trim().toLowerCase()
    if (typeof doc.date === 'string')
      doc.date = doc.date.trim() === '' ? null : normalizeDate(doc.date)
    if (doc.title === '') doc.title = null
    out.document = doc
  }

  if (Array.isArray(raw.amounts)) {
    out.amounts = raw.amounts.map((item: unknown) => {
      if (!isRecord(item)) return item
      const fixed = { ...item }
      if (typeof fixed.value === 'string')
        fixed.value = parseLocaleNumber(fixed.value) ?? fixed.value
      if (typeof fixed.currency === 'string') fixed.currency = normalizeCurrency(fixed.currency)
      return fixed
    })
  }

  if (Array.isArray(raw.dates)) {
    out.dates = raw.dates.map((item: unknown) =>
      isRecord(item) && typeof item.date === 'string'
        ? { ...item, date: normalizeDate(item.date) }
        : item,
    )
  }

  if (raw.warnings === undefined || raw.warnings === null) out.warnings = []
  if (raw.keywords === undefined || raw.keywords === null) out.keywords = []
  return out
}
