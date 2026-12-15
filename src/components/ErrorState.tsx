interface Props {
  message: string
  canRetry: boolean
  onRetry: () => void
  onReset: () => void
}

export function ErrorState({ message, canRetry, onRetry, onReset }: Props) {
  return (
    <section className="error" role="alert" aria-labelledby="error-title">
      <p className="eyebrow eyebrow-danger">Błąd</p>
      <h1 id="error-title" className="error-title">
        Nie udało się przeanalizować dokumentu
      </h1>
      <p className="error-message">{message}</p>
      <div className="actions">
        {canRetry && (
          <button type="button" className="btn btn-primary" onClick={onRetry}>
            Spróbuj ponownie
          </button>
        )}
        <button type="button" className="btn btn-outline" onClick={onReset}>
          Wybierz inny plik
        </button>
      </div>
    </section>
  )
}
