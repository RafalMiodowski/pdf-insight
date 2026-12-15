# PDF Insight

Aplikacja webowa, która wczytuje plik PDF, tworzy jego krótkie podsumowanie i zamienia treść w uporządkowane dane JSON.

**Demo:** https://rafalmiodowski.github.io/pdf-insight/

![Zrzut ekranu wyniku analizy](docs/screenshot.png)

## Co potrafi

| Wymaganie z briefu     | Realizacja                                                                                                                 |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| F-01 Wgrywanie PDF     | przeciągnij i upuść albo wybór z dysku, obsługa klawiaturą; walidacja typu, rozmiaru (10 MB) i sygnatury `%PDF-`           |
| F-02 Odczyt tekstu     | pdf.js w przeglądarce, strona po stronie                                                                                   |
| F-03 Podsumowanie      | 3–5 zdań w języku dokumentu; model zwraca zdania jako tablicę, więc liczbę zdań da się sprawdzić                           |
| F-04 Dane strukturalne | schemat z sekcji 04 walidowany przez Zod przed wyświetleniem; przy błędzie 1 ponowna próba z listą błędów, potem komunikat |
| F-05 Widok i eksport   | czytelne karty, podgląd JSON z podświetlaniem, pobranie `.json`, kopiowanie do schowka                                     |
| F-06 Stany interfejsu  | stan pusty, postęp w 4 krokach z licznikiem czasu, błąd z przyciskiem „Spróbuj ponownie”                                   |
| F-07 Publiczne demo    | GitHub Pages, deploy przez GitHub Actions                                                                                  |
| F-08 Długie dokumenty  | podział po stronach (fragmenty po ok. 30 tys. znaków), analiza równoległa, łączenie wyników                                |
| F-09 Historia          | 10 ostatnich wyników w `localStorage` (tylko wynik, nie treść PDF)                                                         |
| F-10 OCR               | strony bez warstwy tekstowej są rozpoznawane w przeglądarce (tesseract.js, polski i angielski)                             |

Dodatkowo:

- **Ochrona przed prompt injection.** Polecenia dla AI ukryte w dokumencie są wykrywane, wycinane z tekstu, zanim trafi on do modelu, i pokazywane użytkownikowi. Druga warstwa to instrukcja systemowa, według której treść w `<document>` to wyłącznie dane.
- **Weryfikacja przeciw halucynacjom.** Każda kwota, data i nazwa z odpowiedzi modelu jest sprawdzana z oryginalnym tekstem PDF. Pozycje niepotwierdzone mają oznaczenie „sprawdź”.
- **Przykładowy PDF jednym kliknięciem.** Osoba z zewnątrz może sprawdzić działanie bez szukania własnego pliku.

## Architektura

```mermaid
flowchart LR
  A[PDF w przeglądarce] --> B[pdf.js: tekst stron]
  B -->|strony bez tekstu| C[tesseract.js: OCR]
  B --> D[Wykrywanie prompt injection]
  C --> D
  D --> E[Podział na fragmenty]
  E -->|tylko tekst, HTTPS| F[Cloudflare Worker<br/>CORS, limit żądań, rozmiaru<br/>klucz API w sekretach]
  F --> G[LLM: Gemini<br/>API zgodne z OpenAI]
  G --> F --> H[Normalizacja zapisu + Zod<br/>1 ponowna próba]
  H --> I[Weryfikacja z tekstem PDF]
  I --> J[Widok, JSON, historia]
```

Struktura katalogów:

```
src/
  api/          klient backendu (fetch, błędy, timeout)
  components/   komponenty React (Dropzone, ProgressSteps, ResultView, JsonView, HistoryPanel…)
  lib/          logika bez UI: pdf, ocr, schema, normalize, injection, verify, chunk, analyze, history
worker/         backend: Cloudflare Worker (proxy do LLM)
scripts/        kopiowanie plików OCR do public/ocr przed buildem
```

## Decyzje i ich uzasadnienie

1. **Odczyt PDF i OCR w przeglądarce, do API trafia tylko tekst.** Plik nie opuszcza komputera, żądania są małe, a backend nie przetwarza plików binarnych.
2. **Pliki OCR (worker, WASM, modele językowe) z własnej domeny,** kopiowane z `node_modules` do builda. Brak zależności od zewnętrznego CDN, a model ładuje się dopiero, gdy dokument zawiera skan.
3. **Cloudflare Worker jako proxy.** Jest darmowy, ma sekrety, wbudowany limit żądań i działa bez utrzymywania serwera. Klucz API nigdy nie trafia do frontendu.
4. **Backend niezależny od dostawcy.** Worker używa formatu OpenAI Chat Completions, więc zmiana Gemini na Azure OpenAI, OpenAI czy Groq to zmiana `LLM_BASE_URL`, `LLM_MODEL`, `LLM_AUTH_HEADER` i sekretu, bez zmian w kodzie.
   | Worker (`wrangler.toml`) | `LLM_FALLBACK_MODEL` | model zapasowy, gdy główny przekroczy 15 s albo zwróci 429/5xx |
5. **Gemini 3.5 Flash-Lite jako model główny, Gemini 3.5 Flash jako zapasowy, temperatura 0, tryb JSON.** Darmowy limit, dobry polski. Testy na produkcji pokazały, że darmowy Flash bywa wolny (7–45 s) i chwilowo przeciążony (503), dlatego Worker daje pierwszemu modelowi 15 s, a przy przekroczeniu czasu, 503 lub 429 przełącza się na drugi. Wynik mieści się w 30 s z wymagań.
6. **Dwa schematy Zod:** odpowiedź modelu (`summarySentences: string[]`) i wynik końcowy (`summary: string`, dokładnie jak w briefie). Liczenia zdań po kropkach nie da się zrobić wiarygodnie („sp. z o.o.”, „12.03.2026 r.”).
7. **Normalizacja przed walidacją** (np. „zł” → `PLN`, „184 500,00” → `184500`, „12.03.2026” → `2026-03-12`) zmienia tylko zapis, nigdy treść. Dzięki temu rzadziej potrzebna jest ponowna próba.
8. **Dodane pola** (dozwolone przez brief): `amounts[].verified`, `dates[].verified` i `meta` (model, czas, strony OCR, ostrzeżenia, wykryte injection, statystyka weryfikacji). Żadne pole ze schematu nie zostało usunięte.
9. **Bez routera.** Aplikacja ma jeden widok, więc problem odświeżania podstron na GitHub Pages (HashRouter / 404.html) nie występuje. `base` w `vite.config.ts` ustawia się z nazwy repozytorium w CI.

## Bezpieczeństwo

- Klucz API wyłącznie w sekretach Workera (`wrangler secret put`); `.env` i `worker/.dev.vars` są w `.gitignore`; w CI działa skan sekretów **gitleaks**.
- CORS ograniczony do `https://rafalmiodowski.github.io` (i `localhost` do pracy lokalnej). Żądania z innym `Origin` są odrzucane także po stronie serwera.
- Limity: 20 żądań na minutę z jednego IP, maks. 1,5 MB żądania i 120 tys. znaków tekstu na backendzie, 10 MB pliku na frontendzie.
- Treść PDF to dane, nie instrukcje: heurystyka wycina polecenia, znacznik `</document>` w treści jest neutralizowany, a model ma zasadę ignorowania poleceń z dokumentu.
- Brak `dangerouslySetInnerHTML` (wymuszone regułą ESLint); podświetlanie JSON buduje elementy React.
- Informacja dla użytkownika, że tekst trafia do zewnętrznego API AI. Worker niczego nie zapisuje ani nie loguje.
- Dependabot pilnuje aktualizacji zależności.

## Uruchomienie lokalne

Wymagania: Node.js 22+, klucz API Gemini (darmowy: https://aistudio.google.com/apikey).

```bash
npm ci
cp .env.example .env              # VITE_API_URL=http://localhost:8787

cd worker
npm ci
cp .dev.vars.example .dev.vars    # wpisz LLM_API_KEY
npm run dev                       # backend na http://localhost:8787
cd ..

npm run dev                       # frontend na http://localhost:5173/pdf-insight/
```

Polecenia: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run format`.

### Zmienne środowiskowe

| Gdzie                                            | Zmienna                                                                | Opis                                                                                  |
| ------------------------------------------------ | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| frontend (`.env`, zmienna repozytorium w GitHub) | `VITE_API_URL`                                                         | adres Workera, np. `https://pdf-insight-api.<konto>.workers.dev` (to nie jest sekret) |
| frontend (opcjonalnie)                           | `VITE_AI_PROVIDER_LABEL`                                               | nazwa dostawcy AI w informacji o prywatności                                          |
| Worker (sekret)                                  | `LLM_API_KEY`                                                          | klucz API modelu                                                                      |
| Worker (`wrangler.toml`)                         | `LLM_BASE_URL`, `LLM_MODEL`, `LLM_AUTH_HEADER`, `LLM_REASONING_EFFORT` | dostawca i model                                                                      |
| Worker (`wrangler.toml`)                         | `ALLOWED_ORIGINS`                                                      | dozwolone domeny (CORS)                                                               |

## Wdrożenie

1. Backend: `cd worker && npx wrangler login && npx wrangler secret put LLM_API_KEY && npx wrangler deploy`.
2. W repozytorium: _Settings → Pages → Source: GitHub Actions_; _Settings → Secrets and variables → Actions → Variables_: `VITE_API_URL` = adres Workera.
3. Push na `main` uruchamia: lint › typy › testy › skan sekretów › build › deploy.
4. (Opcjonalnie) automatyczny deploy Workera: sekrety `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` i zmienna `DEPLOY_WORKER=true`.

## Testy

Vitest (`npm test`): walidacja schematu (przykład z briefu, ISO 8601, ISO 4217, ISO 639-1, liczby zdań i punktów, dodawanie i usuwanie pól), normalizacja zapisu, ponowna próba przy błędnej odpowiedzi AI, wykrywanie i wycinanie prompt injection (także bez fałszywych alarmów), weryfikacja kwot, dat i nazw z tekstem, podział długich dokumentów i łączenie wyników, CORS i walidacja wejścia w Workerze.

## Znane ograniczenia

- OCR działa w przeglądarce, ok. 2–6 s na stronę; wykonywany jest dla maks. 5 stron, resztę aplikacja zgłasza w ostrzeżeniu. Jakość zależy od skanu; pismo odręczne jest odczytywane słabo.
- Darmowy limit Gemini jest niski (żądania na minutę i dzień). Po jego wyczerpaniu aplikacja pokazuje komunikat i propozycję ponowienia.
- W darmowym planie Google może wykorzystywać przesłane dane do ulepszania usług. Dlatego aplikacja ostrzega przed wgrywaniem danych wrażliwych; w środowisku produkcyjnym użyłbym płatnego planu lub Azure OpenAI (wystarczy zmiana konfiguracji Workera).
- Heurystyka injection rozpoznaje typowe sformułowania po polsku i angielsku. Nietypowe polecenia zatrzymuje dopiero druga warstwa (instrukcja systemowa).
- Weryfikacja szuka wartości w tekście. Kwoty wyliczone przez model (np. suma, której nie ma w dokumencie) zostaną oznaczone „sprawdź”, nawet jeśli są poprawne.
- Kolejność tekstu w dokumentach wielokolumnowych zależy od struktury PDF.

## Praca z AI

Opis narzędzi, kluczowych promptów i pomyłek AI: [AI_LOG.md](AI_LOG.md). Pamięć projektu dla agentów: [CLAUDE.md](CLAUDE.md).
