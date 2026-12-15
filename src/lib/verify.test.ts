import { describe, expect, it } from 'vitest'
import { createVerifier, extractDates, extractNumbers } from './verify'

const text = `zawarta w Gdańsku w dniu 12.03.2026 r. reprezentowana przez: Annę Kowalczyk — Prezes Zarządu oraz Marka Zielińskiego.
Wynagrodzenie 184 500,00 zł netto. Licencje 2 150 EUR rocznie. Go-live: 12 października 2026 r.
Wzrost przychodów o 4,2 mln zł rocznie. Abonament (295
200,00 zł za 24 miesiące). Kwadrat Software S.A.`

describe('ekstrakcja z tekstu', () => {
  it('znajduje liczby w polskim zapisie', () => {
    const numbers = extractNumbers(text)
    expect(numbers).toContain(184500)
    expect(numbers).toContain(2150)
    expect(numbers).toContain(4200000)
    expect(numbers).toContain(295200)
  })
  it('znajduje daty w różnych zapisach', () => {
    const dates = extractDates(text)
    expect(dates.has('2026-03-12')).toBe(true)
    expect(dates.has('2026-10-12')).toBe(true)
  })
})

describe('weryfikacja przeciw halucynacjom', () => {
  const v = createVerifier(text)
  it('potwierdza dane obecne w tekście', () => {
    expect(v.amount(184500)).toBe(true)
    expect(v.date('2026-10-12')).toBe(true)
    expect(v.name('Anna Kowalczyk')).toBe(true)
    expect(v.name('Marek Zieliński')).toBe(true)
    expect(v.name('Kwadrat Software S.A.')).toBe(true)
  })
  it('oznacza dane, których nie ma w dokumencie', () => {
    expect(v.amount(1)).toBe(false)
    expect(v.amount(999999)).toBe(false)
    expect(v.date('2027-01-01')).toBe(false)
    expect(v.name('Jan Nowak')).toBe(false)
  })
})
