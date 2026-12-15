import { analyzeText, ApiError, type AnalyzeRequest } from '../api/client'
import { buildMergeInput, mergeStructured, splitIntoChunks } from './chunk'
import { scanForInjection } from './injection'
import { coerceAiResponse } from './normalize'
import { MAX_OCR_PAGES, ocrPages } from './ocr'
import { extractPages, openPdf } from './pdf'
import {
  aiResponseSchema,
  describeIssues,
  resultSchema,
  type AiResponse,
  type InsightResult,
} from './schema'
import { joinPages } from './text'
import type { PageText, Progress } from './types'
import { createVerifier } from './verify'

export class AnalysisError extends Error {
  override name = 'AnalysisError'
}

/** Liczba równoległych zapytań przy długich dokumentach (darmowe limity API są niskie). */
const CONCURRENCY = 2

/**
 * Jedno wywołanie modelu z walidacją. Brief: „Błędna odpowiedź AI: 1 ponowna próba,
 * potem komunikat błędu” — przy ponownej próbie model dostaje swoją odpowiedź i listę błędów.
 */
export async function requestValidated(
  request: AnalyzeRequest,
  signal?: AbortSignal,
  call: typeof analyzeText = analyzeText,
): Promise<{ data: AiResponse; model: string; retried: boolean }> {
  let previous: { raw: string; errors: string } | undefined
  for (let attempt = 0; attempt < 2; attempt++) {
    const repair = previous
      ? { previous: previous.raw.slice(0, 40_000), errors: previous.errors }
      : undefined
    try {
      const response = await call(repair ? { ...request, repair } : request, signal)
      const parsed = aiResponseSchema.safeParse(coerceAiResponse(response.result))
      if (parsed.success) return { data: parsed.data, model: response.model, retried: attempt > 0 }
      previous = { raw: response.raw, errors: describeIssues(parsed.error) }
    } catch (error) {
      // niepoprawny JSON od modelu też liczy się jako „błędna odpowiedź AI”
      if (error instanceof ApiError && error.code === 'AI_INVALID_JSON') {
        previous = { raw: '', errors: 'Odpowiedź nie była poprawnym obiektem JSON.' }
        continue
      }
      throw error
    }
  }
  throw new AnalysisError(
    'Model AI dwukrotnie zwrócił dane niezgodne ze schematem. Spróbuj ponownie — wynik nie został wyświetlony, bo nie przeszedł walidacji.',
  )
}

async function mapLimited<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array<R>(items.length)
  let next = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++
      const item = items[index]
      if (item !== undefined) results[index] = await fn(item, index)
    }
  })
  await Promise.all(workers)
  return results
}

export async function analyzePdf(
  file: File,
  onProgress: (p: Progress) => void,
  signal?: AbortSignal,
): Promise<InsightResult> {
  const started = performance.now()
  const warnings: string[] = []

  // KROK 2 — odczyt tekstu
  onProgress({ step: 'read', detail: 'Otwieranie dokumentu…' })
  const { pdf, close } = await openPdf(await file.arrayBuffer())
  try {
    let pages: PageText[] = await extractPages(pdf, (n, total) =>
      onProgress({ step: 'read', detail: `Odczyt tekstu: strona ${n} z ${total}` }),
    )

    // KROK 2b — OCR stron bez warstwy tekstowej
    const scanned = pages.filter((p) => p.source === 'empty').map((p) => p.page)
    const toOcr = scanned.slice(0, MAX_OCR_PAGES)
    if (scanned.length > toOcr.length) {
      warnings.push(
        `Dokument ma ${scanned.length} stron bez tekstu. OCR wykonano dla pierwszych ${MAX_OCR_PAGES}: ${toOcr.join(', ')}.`,
      )
    }
    const ocrDone: number[] = []
    if (toOcr.length > 0) {
      try {
        const ocr = await ocrPages(pdf, toOcr, (n, i, total) =>
          onProgress({ step: 'ocr', detail: `OCR skanu: strona ${n} (${i} z ${total})` }),
        )
        pages = pages.map((p) => {
          const text = ocr.get(p.page)
          if (text === undefined || text.replace(/\s/g, '').length < 10) return p
          ocrDone.push(p.page)
          return { ...p, text, source: 'ocr' }
        })
      } catch {
        warnings.push(
          `Nie udało się wykonać OCR stron: ${toOcr.join(', ')}. Ich treść nie została uwzględniona.`,
        )
      }
    }
    if (ocrDone.length > 0) {
      warnings.push(
        ocrDone.length === 1
          ? `Strona ${ocrDone.join('')} to skan bez warstwy tekstowej — tekst rozpoznano przez OCR, możliwe drobne błędy odczytu.`
          : `Strony ${ocrDone.join(', ')} to skany bez warstwy tekstowej — tekst rozpoznano przez OCR, możliwe drobne błędy odczytu.`,
      )
    }

    const fullText = joinPages(pages)
    if (fullText.replace(/\s/g, '').length < 20) {
      throw new AnalysisError(
        'Nie znaleziono tekstu w dokumencie. Plik może zawierać same obrazy, których nie udało się rozpoznać.',
      )
    }

    // Bezpieczeństwo — treść PDF to dane, nie instrukcje
    const injection = scanForInjection(pages)
    if (injection.detected) {
      warnings.push(
        `Dokument zawiera ${injection.fragments.length === 1 ? 'fragment wyglądający' : 'fragmenty wyglądające'} na polecenie dla AI (str. ${[...new Set(injection.fragments.map((f) => f.page))].join(', ')}). ${injection.fragments.length === 1 ? 'Został pominięty' : 'Zostały pominięte'} w analizie i nie wpłynął na wynik.`,
      )
    }

    // KROK 3 — analiza AI (jedno zapytanie albo fragmenty + scalenie)
    const chunks = splitIntoChunks(injection.sanitizedPages)
    const base = { fileName: file.name, pages: pdf.numPages }
    let ai: AiResponse
    let model: string
    const [single] = chunks
    if (chunks.length === 1 && single !== undefined) {
      onProgress({ step: 'analyze', detail: 'Analiza AI: podsumowanie i dane…' })
      const res = await requestValidated({ ...base, mode: 'document', text: single }, signal)
      ai = res.data
      model = res.model
    } else {
      let done = 0
      onProgress({
        step: 'analyze',
        detail: `Długi dokument: analiza ${chunks.length} fragmentów…`,
      })
      const partials = await mapLimited(chunks, CONCURRENCY, async (text, index) => {
        const res = await requestValidated(
          { ...base, mode: 'chunk', text, chunk: { index: index + 1, total: chunks.length } },
          signal,
        )
        done++
        onProgress({
          step: 'analyze',
          detail: `Przeanalizowano fragment ${done} z ${chunks.length}`,
        })
        return res
      })
      onProgress({ step: 'analyze', detail: 'Łączenie wyników fragmentów…' })
      const merged = await requestValidated(
        { ...base, mode: 'merge', text: buildMergeInput(partials.map((p) => p.data)) },
        signal,
      )
      const structured = mergeStructured(partials.map((p) => p.data))
      ai = {
        ...merged.data,
        ...structured,
        warnings: [...structured.warnings, ...merged.data.warnings],
      }
      model = merged.model
    }

    // Weryfikacja przeciw halucynacjom — na ORYGINALNYM tekście dokumentu
    onProgress({ step: 'verify', detail: 'Weryfikacja danych z tekstem dokumentu…' })
    const verifier = createVerifier(fullText)
    const amounts = ai.amounts.map((a) => ({ ...a, verified: verifier.amount(a.value) }))
    const dates = ai.dates.map((d) => ({ ...d, verified: verifier.date(d.date) }))
    const unverifiedEntities = [...ai.entities.organizations, ...ai.entities.people].filter(
      (n) => !verifier.name(n),
    )

    const result: InsightResult = {
      document: { ...base, ...ai.document },
      summary: ai.summarySentences.map((s) => s.trim()).join(' '),
      keyPoints: ai.keyPoints,
      entities: ai.entities,
      amounts,
      dates,
      keywords: ai.keywords,
      meta: {
        model,
        analyzedAt: new Date().toISOString(),
        durationMs: Math.round(performance.now() - started),
        chunks: chunks.length,
        ocrPages: ocrDone,
        // gdy sami wykryliśmy injection, nie dublujemy tej samej uwagi zgłoszonej przez model
        warnings: [
          ...warnings,
          ...ai.warnings.filter(
            (w) =>
              w.trim().length > 0 && !(injection.detected && /polecen|instrukcj|prompt/i.test(w)),
          ),
        ],
        injection: { detected: injection.detected, fragments: injection.fragments },
        verification: {
          amounts: { verified: amounts.filter((a) => a.verified).length, total: amounts.length },
          dates: { verified: dates.filter((d) => d.verified).length, total: dates.length },
          unverifiedEntities,
        },
      },
    }

    // Ostateczna walidacja wyniku przed wyświetleniem (F-04)
    const final = resultSchema.safeParse(result)
    if (!final.success)
      throw new AnalysisError(
        `Wynik nie przeszedł walidacji schematu: ${describeIssues(final.error)}`,
      )
    onProgress({ step: 'done', detail: 'Gotowe' })
    return final.data
  } finally {
    void close()
  }
}
