/** Meaning of each star – praise only: even one star is still a compliment. */
const LABELS = ['Auch schön!', 'Hübsch', 'Schön', 'Prächtig', 'Traumbaum'] as const

export function starLabel(value: number | null): string | null {
  if (value === null) return null
  return LABELS[value - 1] ?? null
}
