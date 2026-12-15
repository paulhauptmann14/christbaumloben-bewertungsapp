export const STATUS_KEYS = ['setup', 'active', 'finished'] as const
export type TastingStatus = (typeof STATUS_KEYS)[number]

export const STATUS_LABELS: Record<TastingStatus, string> = {
  setup: 'Vorbereitung',
  active: 'Läuft',
  finished: 'Beendet',
}

/** Status explanation for the host. */
export function statusHint(status: TastingStatus): string {
  if (status === 'setup') return 'Gäste können beitreten, aber noch nicht bewerten.'
  if (status === 'active') return 'Gäste bewerten. Ergebnisse sind live.'
  return 'Bewertungen sind gesperrt.'
}

/**
 * Deleting wines and adding/removing/moving criteria only during setup: otherwise ratings get lost
 * or become incomplete. Reordering wines is always allowed – ratings follow the wine, not its number.
 */
export const canEditStructure = (status: TastingStatus) => status === 'setup'
export const STRUCTURE_LOCK_HINT =
  'Das Tasting läuft. Kriterien und Bewertungssystem ändern geht nur in der Vorbereitung, umbenennen immer.'
export const WINE_LOCK_HINT =
  'Das Tasting läuft. Umsortieren geht weiter, Löschen nur in der Vorbereitung.'
/** Longer explanation behind the info button next to WINE_LOCK_HINT */
export const WINE_REORDER_INFO =
  'Umsortieren ändert nur die Nummern. Die Sterne bleiben beim Wein. Das ist richtig, wenn du die Reihenfolge für die nächsten Gläser änderst. Wurde schon falsch eingeschenkt (Glas 2 war in Wahrheit Wein 3), tausch stattdessen die Angaben der beiden Weine über ✎ – dann passen die Sterne wieder zum Glas.'
/** Shown instead of a rating-system switch while ratings exist: says what it takes to get out */
export const RATING_SYSTEM_LOCKED_HINT =
  'Es gibt schon Bewertungen. Zum Wechseln entfern zuerst die Gäste unter Teilnehmer.'

export const canJoin = (status: TastingStatus) => status !== 'finished'
export const canRate = (status: TastingStatus) => status === 'active'
export const canSeeResults = (status: TastingStatus, isAdmin: boolean) => isAdmin || status !== 'setup'
/** Notes only at the end – before that they would influence the other guests. */
export const canSeeNotes = (status: TastingStatus) => status === 'finished'

const ALLOWED: Record<TastingStatus, TastingStatus[]> = {
  setup: ['active'],
  active: ['setup', 'finished'],
  finished: ['active'],
}

export function canTransition(
  from: TastingStatus,
  to: TastingStatus,
  counts: { wineCount: number; criteriaCount: number },
): { ok: true } | { ok: false; reason: string } {
  if (!ALLOWED[from].includes(to)) return { ok: false, reason: 'Dieser Statuswechsel ist nicht möglich.' }
  if (to === 'active' && counts.wineCount === 0) {
    return { ok: false, reason: 'Füg zuerst mindestens einen Wein hinzu.' }
  }
  if (to === 'active' && counts.criteriaCount === 0) {
    return { ok: false, reason: 'Leg zuerst mindestens ein Bewertungskriterium an.' }
  }
  return { ok: true }
}
