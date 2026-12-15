import { describe, expect, it } from 'vitest'
import { mergeStructured, splitIntoChunks } from './chunk'
import type { AiResponse } from './schema'
import type { PageText } from './types'

const pages = (count: number, size: number): PageText[] =>
  Array.from({ length: count }, (_, i) => ({
    page: i + 1,
    text: `Akapit strony ${i + 1}. ${'x'.repeat(size)}`,
    source: 'text' as const,
  }))

describe('dzielenie długich dokumentów (F-08)', () => {
  it('krótki dokument to jeden fragment', () => {
    expect(splitIntoChunks(pages(3, 1000))).toHaveLength(1)
  })
  it('długi dokument dzieli po stronach i nie gubi stron', () => {
    const chunks = splitIntoChunks(pages(30, 4000), 30_000)
    expect(chunks.length).toBeGreaterThan(1)
    chunks.forEach((c) => expect(c.length).toBeLessThanOrEqual(30_000 + 200))
    const all = chunks.join('\n')
    for (let n = 1; n <= 30; n++) expect(all).toContain(`=== Strona ${n} ===`)
  })
  it('bardzo długa pojedyncza strona też jest cięta', () => {
    const chunks = splitIntoChunks([{ page: 1, text: 'y'.repeat(100_000), source: 'text' }], 30_000)
    expect(chunks.length).toBeGreaterThanOrEqual(4)
  })
})

describe('łączenie wyników fragmentów', () => {
  const part = (over: Partial<AiResponse>): AiResponse => ({
    document: { language: 'pl', type: 'umowa', title: null, date: null },
    summarySentences: ['a', 'b', 'c'],
    keyPoints: ['a', 'b', 'c'],
    entities: { organizations: [], people: [] },
    amounts: [],
    dates: [],
    keywords: [],
    warnings: [],
    ...over,
  })
  it('usuwa duplikaty encji, kwot i dat', () => {
    const merged = mergeStructured([
      part({
        entities: { organizations: ['Kwadrat Software S.A.'], people: ['Anna Kowalczyk'] },
        amounts: [{ value: 10, currency: 'PLN', context: 'opłata' }],
      }),
      part({
        entities: {
          organizations: ['KWADRAT SOFTWARE S.A.'],
          people: ['Anna Kowalczyk', 'Julia Mazur'],
        },
        amounts: [{ value: 10, currency: 'PLN', context: 'Opłata' }],
      }),
    ])
    expect(merged.entities.organizations).toHaveLength(1)
    expect(merged.entities.people).toEqual(['Anna Kowalczyk', 'Julia Mazur'])
    expect(merged.amounts).toHaveLength(1)
  })
})
