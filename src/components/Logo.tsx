export function Logo() {
  return (
    <span className="logo">
      <svg viewBox="0 0 20 24" aria-hidden="true" className="logo-mark">
        <path
          d="M2 1h11l5 5v17H2z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path d="M6 12h8M6 16h5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="15" cy="17.5" r="2.6" className="logo-dot" />
      </svg>
      <span className="logo-text">
        PDF <span>Insight</span>
      </span>
    </span>
  )
}
