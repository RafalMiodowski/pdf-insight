import type { Mode } from './prompt'

export const MAX_BODY_BYTES = 1_500_000

export interface AnalyzeInput {
  mode: Mode
  fileName: string
  pages: number
  text: string
  chunk?: { index: number; total: number }
  repair?: { previous: string; errors: string }
}

export function parseOrigins(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter((s) => s.length > 0)
}

/** CORS tylko dla dozwolonych domen (demo na GitHub Pages i lokalny dev). */
export function corsHeaders(
  origin: string | null,
  allowed: readonly string[],
): Record<string, string> {
  const headers: Record<string, string> = { Vary: 'Origin' }
  if (origin && allowed.includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin
    headers['Access-Control-Allow-Methods'] = 'POST, GET, OPTIONS'
    headers['Access-Control-Allow-Headers'] = 'Content-Type'
    headers['Access-Control-Max-Age'] = '86400'
  }
  return headers
}

export function isOriginAllowed(origin: string | null, allowed: readonly string[]): boolean {
  return origin !== null && allowed.includes(origin)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export type Validation =
  { ok: true; value: AnalyzeInput } | { ok: false; status: number; code: string; message: string }

/** Ręczna walidacja wejścia — backend nie ufa frontendowi. */
export function validateInput(body: unknown, maxTextChars: number): Validation {
  const bad = (message: string): Validation => ({
    ok: false,
    status: 400,
    code: 'BAD_REQUEST',
    message,
  })
  if (!isRecord(body)) return bad('Body must be a JSON object')
  const { mode, fileName, pages, text, chunk, repair } = body
  if (mode !== 'document' && mode !== 'chunk' && mode !== 'merge') return bad('Invalid mode')
  if (typeof fileName !== 'string' || fileName.length === 0 || fileName.length > 255)
    return bad('Invalid fileName')
  if (typeof pages !== 'number' || !Number.isInteger(pages) || pages < 1 || pages > 2000)
    return bad('Invalid pages')
  if (typeof text !== 'string' || text.trim().length === 0) return bad('Invalid text')
  if (text.length > maxTextChars)
    return { ok: false, status: 413, code: 'TEXT_TOO_LONG', message: 'Text too long' }

  const value: AnalyzeInput = { mode, fileName, pages, text }
  if (chunk !== undefined) {
    if (!isRecord(chunk) || typeof chunk.index !== 'number' || typeof chunk.total !== 'number')
      return bad('Invalid chunk')
    value.chunk = { index: chunk.index, total: chunk.total }
  }
  if (repair !== undefined) {
    if (
      !isRecord(repair) ||
      typeof repair.previous !== 'string' ||
      typeof repair.errors !== 'string'
    )
      return bad('Invalid repair')
    value.repair = {
      previous: repair.previous.slice(0, 40_000),
      errors: repair.errors.slice(0, 4_000),
    }
  }
  return { ok: true, value }
}

/** Model czasem owija JSON w ```json … ``` — zdejmujemy to przed parsowaniem. */
export function extractJson(content: string): unknown {
  const trimmed = content
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
  try {
    return JSON.parse(trimmed)
  } catch {
    const start = trimmed.indexOf('{')
    const end = trimmed.lastIndexOf('}')
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1))
      } catch {
        return null
      }
    }
    return null
  }
}
