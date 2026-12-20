/** "Geschmack" / "Geruch und Geschmack" / "Geruch, Farbe und Geschmack" */
function joinNames(names: string[]): string {
  return names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} und ${names[names.length - 1]}`
}

/** The message for main criteria without stars – shared by the server check and the check before keeping a rating offline. */
export function missingStarsMessage(names: string[]): string {
  // Without names (or with a blank one) the sentence would read oddly – fall back to the generic one
  if (names.length === 0 || names.some((n) => !n.trim())) return 'Bitte vergib für jedes Kriterium Sterne.'
  return `Bei ${joinNames(names)} fehlen noch Sterne.`
}

/** Field error of a star row without stars */
export const MISSING_STARS_FIELD_ERROR = 'Bitte vergib Sterne.'
