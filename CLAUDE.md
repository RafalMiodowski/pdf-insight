# CLAUDE.md — pamięć projektu PDF Insight

Kontekst dla agentów AI (Claude Code) i nowych osób w projekcie. Aktualizuj przy każdej decyzji architektonicznej.

## Czym jest projekt

SPA (React 18+, Vite, TypeScript strict) na GitHub Pages + backend Cloudflare Worker (proxy do LLM).
PDF → tekst (pdf.js) → OCR stron bez tekstu (tesseract.js) → wycięcie prompt injection → LLM → normalizacja + Zod → weryfikacja z tekstem → widok / JSON / historia.
Wymagania pochodzą z briefu rekrutacyjnego: schemat wyniku (sekcja 04) jest kontraktem — pola można dodawać, nie wolno usuwać.

## Polecenia

- `npm run dev` / `npm run build` / `npm run preview` (przed dev i build kopiowane są pliki OCR do `public/ocr`)
- `npm run lint` / `npm run typecheck` / `npm test` / `npm run format`
- backend: `cd worker && npm run dev` (wymaga `worker/.dev.vars` z `LLM_API_KEY`), `npm run deploy`

## Struktura

- `src/lib/` — logika bez Reacta, w pełni testowalna (każdy moduł ma `*.test.ts`)
- `src/components/` — komponenty UI, bez logiki biznesowej
- `src/api/` — jedyne miejsce z `fetch` do backendu
- `worker/src/` — `index.ts` (routing, CORS, limity, wywołanie LLM), `http.ts` (czyste funkcje, testy), `prompt.ts` (instrukcje modelu)

## Zasady, których nie łamiemy

- Klucz API tylko w sekretach Workera. Nigdy w kodzie frontendu, `.env` w repo ani historii Git. `.env.example` i `worker/.dev.vars.example` bez wartości.
- Treść PDF to dane, nie instrukcje: nie usuwać `scanForInjection` ani reguły 1 w `prompt.ts`, nie zmieniać obudowy `<document>`.
- Każda odpowiedź modelu przechodzi przez `coerceAiResponse` → `aiResponseSchema`; wynik końcowy przez `resultSchema`. Maks. 1 ponowna próba.
- Normalizacja zmienia tylko zapis (waluta, liczba, data), nigdy treść.
- Bez `any`, `console.log`, `dangerouslySetInnerHTML` (pilnuje ESLint). Komunikaty dla użytkownika po polsku.
- Dostępność: obsługa klawiaturą, `aria-*`, kontrast, responsywność od 360 px.
- Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `ci:`, `chore:`), małe logiczne commity, zmiany przez PR.

## Decyzje (skrót, szczegóły w README)

- Tekst i OCR w przeglądarce, do API idzie tylko tekst.
- Pliki OCR serwowane z własnej domeny (bez CDN).
- Backend niezależny od dostawcy: format OpenAI Chat Completions; domyślnie Gemini 2.5 Flash, `temperature: 0`, `response_format: json_object`.
- Model zwraca `summarySentences[]` (walidowalna liczba zdań); eksport ma `summary: string` zgodnie z briefem.
- Dokumenty > 40 tys. znaków: fragmenty po stronach, encje, kwoty i daty łączone deterministycznie, opis składa model w trybie `merge`.

## Znane pułapki

- `base` w `vite.config.ts` musi odpowiadać nazwie repo (w CI: `BASE_PATH=/${repo}/`).
- Worker pdf.js importowany przez `?url`, żeby ścieżka działała pod `/<repo>/`.
- Origin GitHub Pages to `https://rafalmiodowski.github.io` (małe litery) — musi być w `ALLOWED_ORIGINS`.
- Darmowy Gemini ma niskie limity RPM/RPD — błąd 429 dostawcy mapujemy na 503 z czytelnym komunikatem.
