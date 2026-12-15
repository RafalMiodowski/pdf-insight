import { resultSchema, type InsightResult } from './schema'

const KEY = 'pdf-insight:history:v1'
export const HISTORY_LIMIT = 10

export interface HistoryEntry {
  id: string
  savedAt: string
  result: InsightResult
}

/** Historia trzymana tylko w localStorage tej przeglądarki — zapisujemy wynik, nie treść PDF. */
export function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.flatMap((entry: unknown) => {
      if (typeof entry !== 'object' || entry === null) return []
      const { id, savedAt, result } = entry as Record<string, unknown>
      const check = resultSchema.safeParse(result)
      if (typeof id !== 'string' || typeof savedAt !== 'string' || !check.success) return []
      return [{ id, savedAt, result: check.data }]
    })
  } catch {
    return []
  }
}

export function saveToHistory(
  result: InsightResult,
  current: readonly HistoryEntry[],
): HistoryEntry[] {
  const entry: HistoryEntry = { id: crypto.randomUUID(), savedAt: new Date().toISOString(), result }
  const next = [entry, ...current].slice(0, HISTORY_LIMIT)
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // brak miejsca lub tryb prywatny — historia po prostu nie zostanie zapisana
  }
  return next
}

export function clearHistory(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // ignorujemy — nic do usunięcia
  }
}

export function removeFromHistory(id: string, current: readonly HistoryEntry[]): HistoryEntry[] {
  const next = current.filter((e) => e.id !== id)
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // jw.
  }
  return next
}
