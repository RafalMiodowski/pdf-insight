import { describe, expect, it } from 'vitest'
import { coerceAiResponse } from './normalize'
import { aiResponseSchema, resultSchema } from './schema'

/** Przykład dokładnie ze schematu w briefie (sekcja 04). */
const briefExample = {
  document: {
    fileName: 'umowa.pdf',
    pages: 4,
    language: 'pl',
    type: 'umowa',
    title: 'Umowa serwisowa',
    date: '2026-09-01',
  },
  summary: 'Umowa określa zasady świadczenia usług serwisowych.',
  keyPoints: ['Okres umowy 12 mies.', 'Wynagrodzenie 12 500 zł', 'SLA 99,5%'],
  entities: { organizations: ['Przykład sp. z o.o.'], people: [] },
  amounts: [{ value: 12500.0, currency: 'PLN', context: 'wynagrodzenie' }],
  dates: [{ date: '2026-10-01', context: 'termin płatności' }],
  keywords: ['serwis', 'SLA'],
}

const validAi = {
  document: { language: 'pl', type: 'umowa', title: 'Umowa serwisowa', date: '2026-09-01' },
  summarySentences: ['Zdanie pierwsze.', 'Zdanie drugie.', 'Zdanie trzecie.'],
  keyPoints: ['a', 'b', 'c'],
  entities: { organizations: ['Przykład sp. z o.o.'], people: [] },
  amounts: [{ value: 12500, currency: 'PLN', context: 'wynagrodzenie' }],
  dates: [{ date: '2026-10-01', context: 'termin płatności' }],
  keywords: ['serwis'],
  warnings: [],
}

describe('schemat wyniku (brief, sekcja 04)', () => {
  it('przyjmuje przykład z briefu', () => {
    expect(resultSchema.safeParse(briefExample).success).toBe(true)
  })

  it('pozwala dodawać pola, ale nie usuwać wymaganych', () => {
    expect(resultSchema.safeParse({ ...briefExample, extra: 1 }).success).toBe(true)
    const withoutKeywords: Record<string, unknown> = { ...briefExample }
    delete withoutKeywords.keywords
    expect(resultSchema.safeParse(withoutKeywords).success).toBe(false)
  })

  it('brak informacji to null lub []', () => {
    const empty = {
      ...briefExample,
      document: { ...briefExample.document, title: null, date: null },
      amounts: [],
      dates: [],
    }
    expect(resultSchema.safeParse(empty).success).toBe(true)
  })

  it('odrzuca typ spoza listy, zły kod języka i daty spoza ISO 8601', () => {
    expect(
      resultSchema.safeParse({
        ...briefExample,
        document: { ...briefExample.document, type: 'contract' },
      }).success,
    ).toBe(false)
    expect(
      resultSchema.safeParse({
        ...briefExample,
        document: { ...briefExample.document, language: 'polish' },
      }).success,
    ).toBe(false)
    expect(
      resultSchema.safeParse({
        ...briefExample,
        document: { ...briefExample.document, date: '01.09.2026' },
      }).success,
    ).toBe(false)
    expect(
      resultSchema.safeParse({ ...briefExample, dates: [{ date: '2026-02-30', context: 'x' }] })
        .success,
    ).toBe(false)
  })

  it('odrzuca walutę spoza ISO 4217', () => {
    expect(
      resultSchema.safeParse({
        ...briefExample,
        amounts: [{ value: 1, currency: 'zł', context: 'x' }],
      }).success,
    ).toBe(false)
    expect(
      resultSchema.safeParse({
        ...briefExample,
        amounts: [{ value: 1, currency: 'XYZ', context: 'x' }],
      }).success,
    ).toBe(false)
    expect(
      resultSchema.safeParse({
        ...briefExample,
        amounts: [{ value: 1, currency: 'EUR', context: 'x' }],
      }).success,
    ).toBe(true)
  })

  it('keyPoints: 3–7 pozycji', () => {
    expect(resultSchema.safeParse({ ...briefExample, keyPoints: ['a', 'b'] }).success).toBe(false)
    expect(resultSchema.safeParse({ ...briefExample, keyPoints: Array(8).fill('x') }).success).toBe(
      false,
    )
  })
})

describe('odpowiedź modelu', () => {
  it('przyjmuje poprawną odpowiedź', () => {
    expect(aiResponseSchema.safeParse(validAi).success).toBe(true)
  })

  it('podsumowanie musi mieć 3–5 zdań', () => {
    expect(aiResponseSchema.safeParse({ ...validAi, summarySentences: ['a', 'b'] }).success).toBe(
      false,
    )
    expect(
      aiResponseSchema.safeParse({ ...validAi, summarySentences: Array(6).fill('x') }).success,
    ).toBe(false)
  })

  it('kwota jako liczba, nie tekst', () => {
    expect(
      aiResponseSchema.safeParse({
        ...validAi,
        amounts: [{ value: '12 500,00', currency: 'PLN', context: 'x' }],
      }).success,
    ).toBe(false)
  })

  it('normalizacja naprawia zapis, ale nie treść', () => {
    const raw = {
      ...validAi,
      document: { ...validAi.document, language: 'PL-pl', date: '12.03.2026' },
      amounts: [{ value: '184 500,00', currency: 'zł', context: 'wynagrodzenie' }],
      dates: [{ date: '1.04.2026', context: 'start' }],
      warnings: undefined,
    }
    const parsed = aiResponseSchema.safeParse(coerceAiResponse(raw))
    expect(parsed.success).toBe(true)
    if (parsed.success) {
      expect(parsed.data.document.language).toBe('pl')
      expect(parsed.data.document.date).toBe('2026-03-12')
      expect(parsed.data.amounts[0]).toEqual({
        value: 184500,
        currency: 'PLN',
        context: 'wynagrodzenie',
      })
      expect(parsed.data.dates[0]?.date).toBe('2026-04-01')
    }
  })
})
