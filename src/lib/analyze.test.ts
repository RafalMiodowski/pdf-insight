import { describe, expect, it, vi } from 'vitest'
import type { AnalyzeRequest, AnalyzeResponse } from '../api/client'
import { AnalysisError, requestValidated } from './analyze'

const good = {
  document: { language: 'pl', type: 'umowa', title: 'Umowa', date: '2026-03-12' },
  summarySentences: ['Jeden.', 'Dwa.', 'Trzy.'],
  keyPoints: ['a', 'b', 'c'],
  entities: { organizations: [], people: [] },
  amounts: [],
  dates: [],
  keywords: [],
  warnings: [],
}
const req: AnalyzeRequest = { mode: 'document', fileName: 'a.pdf', pages: 1, text: 'x' }
const reply = (result: unknown): AnalyzeResponse => ({
  result,
  raw: JSON.stringify(result),
  model: 'test',
})

describe('ponowna próba przy błędnej odpowiedzi AI', () => {
  it('poprawna odpowiedź — bez ponowienia', async () => {
    const call = vi.fn(async () => reply(good))
    const res = await requestValidated(req, undefined, call)
    expect(res.retried).toBe(false)
    expect(call).toHaveBeenCalledTimes(1)
  })

  it('błędna, potem poprawna — 1 ponowna próba z listą błędów', async () => {
    const call = vi.fn<(r: AnalyzeRequest) => Promise<AnalyzeResponse>>()
    call
      .mockResolvedValueOnce(reply({ ...good, summarySentences: ['tylko jedno'] }))
      .mockResolvedValueOnce(reply(good))
    const res = await requestValidated(req, undefined, call)
    expect(res.retried).toBe(true)
    expect(call).toHaveBeenCalledTimes(2)
    expect(call.mock.calls[1]?.[0].repair?.errors).toMatch(/summarySentences/)
  })

  it('dwie błędne odpowiedzi — komunikat błędu, bez trzeciej próby', async () => {
    const call = vi.fn(async () => reply({ nonsense: true }))
    await expect(requestValidated(req, undefined, call)).rejects.toBeInstanceOf(AnalysisError)
    expect(call).toHaveBeenCalledTimes(2)
  })
})
