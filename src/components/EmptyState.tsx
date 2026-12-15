const FEATURES = [
  { title: 'Podsumowanie', text: '3–5 zdań w języku dokumentu — tylko fakty, które w nim są.' },
  {
    title: 'Dane strukturalne',
    text: 'Strony, kwoty, daty i najważniejsze punkty w formacie JSON.',
  },
  {
    title: 'Weryfikacja',
    text: 'Każda kwota i data sprawdzana z tekstem PDF — od razu widać, co potwierdzone.',
  },
]

export function EmptyState() {
  return (
    <section className="empty" aria-label="Co otrzymasz">
      {FEATURES.map((f, i) => (
        <article key={f.title} className="feature">
          <span className="feature-num" aria-hidden="true">
            0{i + 1}
          </span>
          <h3>{f.title}</h3>
          <p>{f.text}</p>
        </article>
      ))}
    </section>
  )
}
