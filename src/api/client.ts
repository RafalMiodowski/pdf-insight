/** Klient backendu (Cloudflare Worker). Frontend nigdy nie zna klucza API — zna tylko adres proxy. */

export type AnalyzeMode = 'document' | 'chunk' | 'merge'

export interface AnalyzeRequest {
  mode: AnalyzeMode
  fileName: string
  pages: number
  text: string
  chunk?: { index: number; total: number }
  repair?: { previous: string; errors: string }
}

export interface AnalyzeResponse {
  result: unknown
  raw: string
  model: string
}

export class ApiError extends Error {
  override name = 'ApiError'
  readonly code: string
  readonly status: number
  constructor(message: string, code: string, status: number) {
    super(message)
    this.code = code
    this.status = status
  }
}

const TIMEOUT_MS = 60_000

const MESSAGES: Record<number, string> = {
  400: 'Serwer odrzucił żądanie (niepoprawne dane).',
  403: 'Ta strona nie ma dostępu do serwera analizy (CORS).',
  413: 'Dokument jest zbyt długi do analizy.',
  429: 'Zbyt wiele analiz w krótkim czasie. Odczekaj minutę i spróbuj ponownie.',
  502: 'Usługa AI zwróciła błąd. Spróbuj ponownie za chwilę.',
  503: 'Usługa AI jest chwilowo przeciążona lub wyczerpano darmowy limit. Spróbuj za kilka minut.',
  504: 'Usługa AI nie odpowiedziała na czas. Spróbuj ponownie.',
}

export function apiBaseUrl(): string {
  const url = import.meta.env.VITE_API_URL
  if (typeof url !== 'string' || url.length === 0) {
    throw new ApiError('Brak konfiguracji adresu serwera analizy (VITE_API_URL).', 'NO_API_URL', 0)
  }
  return url.replace(/\/+$/, '')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

export async function analyzeText(
  request: AnalyzeRequest,
  signal?: AbortSignal,
): Promise<AnalyzeResponse> {
  const controller = new AbortController()
  const timer = setTimeout(
    () => controller.abort(new DOMException('timeout', 'TimeoutError')),
    TIMEOUT_MS,
  )
  signal?.addEventListener('abort', () => controller.abort(signal.reason), { once: true })

  let response: Response
  try {
    response = await fetch(`${apiBaseUrl()}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      signal: controller.signal,
    })
  } catch (error) {
    if (signal?.aborted) throw new ApiError('Analiza została przerwana.', 'ABORTED', 0)
    if (error instanceof DOMException && controller.signal.aborted) {
      throw new ApiError(MESSAGES[504] ?? 'Przekroczono czas oczekiwania.', 'TIMEOUT', 504)
    }
    if (error instanceof ApiError) throw error
    throw new ApiError(
      'Brak połączenia z serwerem analizy. Sprawdź internet i spróbuj ponownie.',
      'NETWORK',
      0,
    )
  } finally {
    clearTimeout(timer)
  }

  const body: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const code =
      isRecord(body) && isRecord(body.error) && typeof body.error.code === 'string'
        ? body.error.code
        : 'HTTP_ERROR'
    throw new ApiError(
      MESSAGES[response.status] ?? `Błąd serwera (${response.status}).`,
      code,
      response.status,
    )
  }
  if (!isRecord(body) || typeof body.raw !== 'string' || typeof body.model !== 'string') {
    throw new ApiError(
      'Serwer zwrócił odpowiedź w nieoczekiwanym formacie.',
      'BAD_RESPONSE',
      response.status,
    )
  }
  return { result: body.result, raw: body.raw, model: body.model }
}
