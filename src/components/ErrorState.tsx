interface Props {
  message: string
  canRetry: boolean
  onRetry: () => void
  onReset: () => void
}

export function ErrorState({ message, canRetry, onRetry, onReset }: Props) {
  return (
    <section className="card error-card" role="alert" aria-labelledby="error-title">
      <div className="error-icon" aria-hidden="true">
        !
      </div>
      <div>
        <h2 id="error-title" className="card-title">
          Nie udało się przeanalizować dokumentu
        </h2>
        <p className="error-message">{message}</p>
        <div className="actions">
          {canRetry && (
            <button type="button" className="btn btn-primary" onClick={onRetry}>
              Spróbuj ponownie
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={onReset}>
            Wybierz inny plik
          </button>
        </div>
      </div>
    </section>
  )
}
