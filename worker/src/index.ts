import {
  corsHeaders,
  extractJson,
  isOriginAllowed,
  MAX_BODY_BYTES,
  parseOrigins,
  validateInput,
  type AnalyzeInput,
} from './http'
import { systemPrompt, userPrompt } from './prompt'

export interface Env {
  /** Sekret: `wrangler secret put LLM_API_KEY` — nigdy w repozytorium. */
  LLM_API_KEY: string
  /** Dowolny endpoint zgodny z OpenAI Chat Completions (Gemini, Azure OpenAI, OpenAI, Groq…). */
  LLM_BASE_URL: string
  LLM_MODEL: string
  /** Model zapasowy, gdy główny jest przeciążony (503/429/5xx). Opcjonalny. */
  LLM_FALLBACK_MODEL?: string
  LLM_REASONING_EFFORT?: string
  /** "bearer" (Gemini, OpenAI, Groq) albo "api-key" (Azure OpenAI). */
  LLM_AUTH_HEADER?: string
  ALLOWED_ORIGINS: string
  MAX_TEXT_CHARS?: string
  RATE_LIMITER?: RateLimit
}

/** Limit pierwszej próby — po nim przełączamy się na model zapasowy (wymaganie: wynik < 30 s). */
const PRIMARY_TIMEOUT_MS = 15_000
const FALLBACK_TIMEOUT_MS = 22_000

const isTransient = (status: number) => status === 429 || status >= 500

function json(data: unknown, status: number, extra: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...extra,
    },
  })
}

function error(
  status: number,
  code: string,
  message: string,
  cors: Record<string, string>,
): Response {
  return json({ error: { code, message } }, status, cors)
}

interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

function buildMessages(input: AnalyzeInput): ChatMessage[] {
  const messages: ChatMessage[] = [
    { role: 'system', content: systemPrompt(input.mode) },
    { role: 'user', content: userPrompt(input) },
  ]
  if (input.repair) {
    if (input.repair.previous) messages.push({ role: 'assistant', content: input.repair.previous })
    messages.push({
      role: 'user',
      content: `Your previous answer failed schema validation:\n${input.repair.errors}\nReturn the complete corrected JSON object only.`,
    })
  }
  return messages
}

async function callModel(
  env: Env,
  model: string,
  messages: ChatMessage[],
  withReasoning: boolean,
  timeoutMs: number,
): Promise<Response> {
  const body: Record<string, unknown> = {
    model,
    messages,
    temperature: 0,
    response_format: { type: 'json_object' },
  }
  if (withReasoning && env.LLM_REASONING_EFFORT) body.reasoning_effort = env.LLM_REASONING_EFFORT
  return fetch(`${env.LLM_BASE_URL.replace(/\/+$/, '')}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(env.LLM_AUTH_HEADER === 'api-key'
        ? { 'api-key': env.LLM_API_KEY }
        : { Authorization: `Bearer ${env.LLM_API_KEY}` }),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  })
}

async function analyze(
  request: Request,
  env: Env,
  cors: Record<string, string>,
): Promise<Response> {
  const length = Number(request.headers.get('Content-Length') ?? '0')
  if (length > MAX_BODY_BYTES) return error(413, 'BODY_TOO_LARGE', 'Request body too large', cors)
  if (!(request.headers.get('Content-Type') ?? '').includes('application/json')) {
    return error(415, 'UNSUPPORTED_MEDIA_TYPE', 'Expected application/json', cors)
  }

  const raw = await request.text()
  if (raw.length > MAX_BODY_BYTES)
    return error(413, 'BODY_TOO_LARGE', 'Request body too large', cors)
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    return error(400, 'BAD_JSON', 'Body is not valid JSON', cors)
  }
  const checked = validateInput(body, Number(env.MAX_TEXT_CHARS ?? '120000'))
  if (!checked.ok) return error(checked.status, checked.code, checked.message, cors)

  const messages = buildMessages(checked.value)
  const callWith = async (model: string, timeoutMs: number): Promise<Response> => {
    const first = await callModel(env, model, messages, true, timeoutMs)
    // część modeli nie obsługuje reasoning_effort — wtedy jedna próba bez tego parametru
    if (first.status === 400 && env.LLM_REASONING_EFFORT)
      return callModel(env, model, messages, false, timeoutMs)
    return first
  }

  let upstream: Response | null = null
  let usedModel = env.LLM_MODEL
  try {
    upstream = await callWith(usedModel, PRIMARY_TIMEOUT_MS)
  } catch {
    upstream = null // przekroczony czas pierwszej próby
  }
  // model przeciążony, chwilowo niedostępny albo zbyt wolny — model zapasowy
  if ((upstream === null || isTransient(upstream.status)) && env.LLM_FALLBACK_MODEL) {
    usedModel = env.LLM_FALLBACK_MODEL
    try {
      upstream = await callWith(usedModel, FALLBACK_TIMEOUT_MS)
    } catch {
      upstream = null
    }
  }
  if (upstream === null)
    return error(504, 'UPSTREAM_TIMEOUT', 'AI provider did not respond in time', cors)

  if (upstream.status === 429 || upstream.status === 503) {
    return error(503, 'UPSTREAM_BUSY', 'AI provider is busy', cors)
  }
  if (!upstream.ok)
    return error(502, 'UPSTREAM_ERROR', `AI provider error ${upstream.status}`, cors)

  const completion: unknown = await upstream.json().catch(() => null)
  const content =
    typeof completion === 'object' &&
    completion !== null &&
    'choices' in completion &&
    Array.isArray(completion.choices)
      ? (completion.choices[0] as { message?: { content?: unknown } } | undefined)?.message?.content
      : undefined
  if (typeof content !== 'string')
    return error(502, 'UPSTREAM_BAD_RESPONSE', 'Unexpected AI provider response', cors)

  // Treści dokumentu nie logujemy ani nie zapisujemy — Worker jest bezstanowy.
  return json(
    { result: extractJson(content), raw: content.slice(0, 60_000), model: usedModel },
    200,
    cors,
  )
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    const origin = request.headers.get('Origin')
    const allowed = parseOrigins(env.ALLOWED_ORIGINS)
    const cors = corsHeaders(origin, allowed)

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: isOriginAllowed(origin, allowed) ? 204 : 403,
        headers: cors,
      })
    }
    if (url.pathname === '/api/health' && request.method === 'GET') {
      return json({ ok: true, model: env.LLM_MODEL }, 200, cors)
    }
    if (url.pathname !== '/api/analyze') return error(404, 'NOT_FOUND', 'Not found', cors)
    if (request.method !== 'POST') return error(405, 'METHOD_NOT_ALLOWED', 'Use POST', cors)
    // Żądania spoza domeny demo odrzucamy także po stronie serwera (CORS chroni tylko przeglądarki).
    if (!isOriginAllowed(origin, allowed))
      return error(403, 'ORIGIN_NOT_ALLOWED', 'Origin not allowed', cors)
    if (!env.LLM_API_KEY) return error(500, 'NOT_CONFIGURED', 'Server is not configured', cors)

    if (env.RATE_LIMITER) {
      const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown'
      const { success } = await env.RATE_LIMITER.limit({ key: ip })
      if (!success) return error(429, 'RATE_LIMITED', 'Too many requests', cors)
    }
    return analyze(request, env, cors)
  },
} satisfies ExportedHandler<Env>
