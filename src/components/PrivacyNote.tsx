const PROVIDER = import.meta.env.VITE_AI_PROVIDER_LABEL ?? 'Google Gemini'

export function PrivacyNote() {
  return (
    <aside className="privacy" aria-label="Informacja o przetwarzaniu danych">
      <svg viewBox="0 0 24 24" aria-hidden="true" className="privacy-icon">
        <path
          d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6l-8-3Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </svg>
      <p>
        <strong>Twój plik trafia do AI.</strong> Tekst odczytany z PDF jest wysyłany do zewnętrznego
        modelu AI ({PROVIDER}) w celu analizy. Odczyt tekstu i OCR odbywają się w Twojej
        przeglądarce, a serwer pośredniczący niczego nie zapisuje. Nie wgrywaj dokumentów z danymi
        wrażliwymi.
      </p>
    </aside>
  )
}
