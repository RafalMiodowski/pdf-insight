import { useId, useRef, useState, type DragEvent, type KeyboardEvent } from 'react'

interface Props {
  onFile: (file: File) => void
  error?: string | null
}

export function Dropzone({ onFile, error = null }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const hintId = useId()
  const errorId = useId()

  const open = () => inputRef.current?.click()

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(false)
    const file = event.dataTransfer.files[0]
    if (file) onFile(file)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      open()
    }
  }

  return (
    <div className="drop-wrap">
      <div
        className={`drop${dragging ? ' is-dragging' : ''}${error ? ' has-error' : ''}`}
        role="button"
        tabIndex={0}
        aria-label="Wybierz plik PDF do analizy"
        aria-describedby={error ? `${hintId} ${errorId}` : hintId}
        onClick={open}
        onKeyDown={onKeyDown}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <span className="drop-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M12 16V4m0 0-4.5 4.5M12 4l4.5 4.5" />
            <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
          </svg>
        </span>
        <span className="drop-title">
          {dragging ? 'Upuść, aby rozpocząć' : 'Upuść plik PDF tutaj'}
        </span>
        <span className="drop-sub">
          lub <span className="drop-link">wybierz z dysku</span>
        </span>
        <span className="drop-hint" id={hintId}>
          PDF do 10 MB. Zeskanowane strony są odczytywane automatycznie.
        </span>
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="visually-hidden"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) onFile(file)
            e.target.value = ''
          }}
        />
      </div>
      {error && (
        <p className="field-error" id={errorId} role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
