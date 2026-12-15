import { describe, expect, it } from 'vitest'
import { normalizeCurrency, normalizeDate, parseLocaleNumber } from './normalize'

describe('parseLocaleNumber', () => {
  it.each([
    ['184 500,00', 184500],
    ['2 150', 2150],
    ['12,5', 12.5],
    ['1,234.50', 1234.5],
    ['1.234,50', 1234.5],
    ['68 080,50 zł', 68080.5],
    ['1.000.000', 1000000],
  ])('%s → %d', (raw, expected) => {
    expect(parseLocaleNumber(raw)).toBe(expected)
  })
  it('zwraca null dla tekstu', () => {
    expect(parseLocaleNumber('dużo')).toBeNull()
  })
})

describe('normalizeCurrency / normalizeDate', () => {
  it('mapuje symbole na ISO 4217', () => {
    expect(normalizeCurrency('zł')).toBe('PLN')
    expect(normalizeCurrency('€')).toBe('EUR')
    expect(normalizeCurrency('usd')).toBe('USD')
  })
  it('zamienia DD.MM.RRRR na ISO 8601', () => {
    expect(normalizeDate('12.03.2026')).toBe('2026-03-12')
    expect(normalizeDate('2026-03-12')).toBe('2026-03-12')
  })
})
