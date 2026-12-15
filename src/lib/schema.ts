import { z } from 'zod'

/** Typy dokumentów dopuszczone przez schemat z briefu (sekcja 04). */
export const DOCUMENT_TYPES = ['faktura', 'umowa', 'oferta', 'raport', 'inne'] as const

const ISO_CURRENCIES: ReadonlySet<string> = new Set(Intl.supportedValuesOf('currency'))

/** Data kalendarzowa ISO 8601 (RRRR-MM-DD), która faktycznie istnieje (np. odrzuca 2026-02-30). */
export const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data musi mieć format RRRR-MM-DD (ISO 8601)')
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00Z`)
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
  }, 'Nieistniejąca data kalendarzowa')

export const currencyCode = z
  .string()
  .regex(/^[A-Z]{3}$/, 'Waluta musi być kodem ISO 4217, np. PLN')
  .refine((code) => ISO_CURRENCIES.has(code), 'Nieznany kod waluty ISO 4217')

const languageCode = z.string().regex(/^[a-z]{2}$/, 'Język musi być kodem ISO 639-1, np. pl')
const nonEmpty = z.string().trim().min(1)

const amountSchema = z.object({
  value: z.number().finite(),
  currency: currencyCode,
  context: nonEmpty,
})

const dateSchema = z.object({
  date: isoDate,
  context: nonEmpty,
})

const entitiesSchema = z.object({
  organizations: z.array(nonEmpty),
  people: z.array(nonEmpty),
})

/**
 * Odpowiedź modelu. Różni się od wyniku końcowego tym, że podsumowanie przychodzi
 * jako tablica zdań — dzięki temu warunek „3–5 zdań” da się sprawdzić deterministycznie
 * (liczenie kropek psują skróty typu „sp. z o.o.” czy „12.03.2026 r.”).
 */
export const aiResponseSchema = z.object({
  document: z.object({
    language: languageCode,
    type: z.enum(DOCUMENT_TYPES),
    title: nonEmpty.nullable(),
    date: isoDate.nullable(),
  }),
  summarySentences: z
    .array(nonEmpty)
    .min(3, 'Podsumowanie: minimum 3 zdania')
    .max(5, 'Podsumowanie: maksimum 5 zdań'),
  keyPoints: z
    .array(nonEmpty)
    .min(3, 'keyPoints: minimum 3 pozycje')
    .max(7, 'keyPoints: maksimum 7 pozycji'),
  entities: entitiesSchema,
  amounts: z.array(amountSchema),
  dates: z.array(dateSchema),
  keywords: z.array(nonEmpty).max(15),
  warnings: z.array(z.string()).default([]),
})

export type AiResponse = z.infer<typeof aiResponseSchema>

/** Wynik końcowy — dokładnie schemat z briefu + pola dodatkowe (dozwolone: „pola można dodawać”). */
export const resultSchema = z.object({
  document: z.object({
    fileName: nonEmpty,
    pages: z.number().int().positive(),
    language: languageCode,
    type: z.enum(DOCUMENT_TYPES),
    title: nonEmpty.nullable(),
    date: isoDate.nullable(),
  }),
  summary: nonEmpty,
  keyPoints: z.array(nonEmpty).min(3).max(7),
  entities: entitiesSchema,
  amounts: z.array(amountSchema.extend({ verified: z.boolean().optional() })),
  dates: z.array(dateSchema.extend({ verified: z.boolean().optional() })),
  keywords: z.array(nonEmpty),
  meta: z
    .object({
      model: z.string(),
      analyzedAt: z.string(),
      durationMs: z.number().nonnegative(),
      chunks: z.number().int().positive(),
      ocrPages: z.array(z.number().int().positive()),
      warnings: z.array(z.string()),
      injection: z.object({
        detected: z.boolean(),
        fragments: z.array(z.object({ page: z.number().int().positive(), text: z.string() })),
      }),
      verification: z.object({
        amounts: z.object({ verified: z.number().int(), total: z.number().int() }),
        dates: z.object({ verified: z.number().int(), total: z.number().int() }),
        unverifiedEntities: z.array(z.string()),
      }),
    })
    .optional(),
})

export type InsightResult = z.infer<typeof resultSchema>
export type ResultMeta = NonNullable<InsightResult['meta']>

/** Czytelny opis błędów walidacji — trafia do modelu przy ponownej próbie i do testów. */
export function describeIssues(error: z.ZodError): string {
  return error.issues
    .slice(0, 15)
    .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
    .join('\n')
}
