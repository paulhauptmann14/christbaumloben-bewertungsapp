import { LIMITS } from '@/lib/limits'

export const STATUS_KEYS = ['setup', 'active', 'finished'] as const
export type RoundStatus = (typeof STATUS_KEYS)[number]

export const STATUS_LABELS: Record<RoundStatus, string> = {
  setup: 'Vorbereitung',
  active: 'Läuft',
  finished: 'Beendet',
}

/** Status explanation for the host. */
export function statusHint(status: RoundStatus): string {
  if (status === 'setup') return 'Gäste können beitreten, aber noch nicht bewerten.'
  if (status === 'active') return 'Gäste bewerten. Ergebnisse sind live.'
  return 'Bewertungen sind gesperrt.'
}

/**
 * Deleting trees and adding/removing/moving criteria only during setup: otherwise ratings get lost
 * or become incomplete. Reordering trees is always allowed – ratings follow the tree, not its number.
 */
export const canEditStructure = (status: RoundStatus) => status === 'setup'
/** How much a main criterion can count (1× is the default); bonus criteria have no weight. */
export const CRITERION_WEIGHTS = [1, 2, 3] as const
export type CriterionWeight = (typeof CRITERION_WEIGHTS)[number]
/** Weights only change how the stars are averaged, so they can change until the result is final. */
export const canSetWeight = (status: RoundStatus) => status !== 'finished'
export const WEIGHT_LOCK_HINT = 'Die Runde ist beendet – die Gewichte stehen fest.'
export const STRUCTURE_LOCK_HINT =
  'Die Runde läuft. Kriterien und Bewertungssystem ändern geht nur in der Vorbereitung, umbenennen immer, Gewichte bis zum Ende.'
export const TREE_LOCK_HINT =
  'Die Runde läuft. Umsortieren geht weiter, Löschen nur in der Vorbereitung.'
/** Longer explanation behind the info button next to TREE_LOCK_HINT */
export const TREE_REORDER_INFO =
  'Umsortieren ändert nur die Nummern. Die Sterne bleiben beim Baum. Das ist richtig, wenn du die Reihenfolge der Besuche änderst. Wurde schon der falsche Baum bewertet (Baum 2 war in Wahrheit Baum 3), tausch stattdessen die Angaben der beiden Bäume über ✎ – dann passen die Sterne wieder zum Baum.'
/** Shown instead of a rating-system switch while ratings exist: says what it takes to get out */
export const RATING_SYSTEM_LOCKED_HINT =
  'Es gibt schon Bewertungen. Zum Wechseln entfern zuerst die Gäste unter Teilnehmer.'

export const canJoin = (status: RoundStatus) => status !== 'finished'
export const canRate = (status: RoundStatus) => status === 'active'
export const canSeeResults = (status: RoundStatus, isAdmin: boolean) => isAdmin || status !== 'setup'
/**
 * Whether guests get the ranking now: always once finished, before that only while the organizer
 * keeps live results on. The organizer's own results tab ignores this.
 */
export const canSeeLiveResults = (round: { status: RoundStatus; liveResults: boolean }) =>
  round.status === 'finished' || round.liveResults
export const LIVE_RESULTS_HIDDEN_HINT = 'Das Ergebnis gibt es am Ende.'
/** Praise only at the end – before that they would influence the other guests. */
export const canSeePraise = (status: RoundStatus) => status === 'finished'

/** New trees until the round ends (the database refuses them once it is finished). */
export const canAddTree = (status: RoundStatus) => status !== 'finished'
export const TREE_ROUND_FINISHED_HINT = 'Die Runde ist beendet. Neue Bäume gehen nicht mehr.'
/** Tree photos: organizer and guests, until the round ends (the database refuses them once it is finished). */
export const canAddPhoto = (status: RoundStatus) => status !== 'finished'
export const PHOTO_ROUND_FINISHED_HINT = 'Die Runde ist beendet. Neue Fotos gehen nicht mehr.'
/** At most LIMITS.treePhotos per tree, everyone's together (add_tree_photo checks it under a lock). */
export const hasPhotoRoom = (count: number) => count < LIMITS.treePhotos
export const PHOTO_LIMIT_HINT = `Dieser Baum hat schon ${LIMITS.treePhotos} Fotos.`
export const photoCountLabel = (count: number) => `${count} von ${LIMITS.treePhotos} Fotos`

/** Who looks at a photo: the organizer (admin session) and/or a guest (participant session). */
export type PhotoViewer = { isAdmin: boolean; participantId: string | null }
/** Guests delete their own photos, the organizer any. `uploader`: participant ID, null = the organizer. */
export const canDeletePhoto = (viewer: PhotoViewer, uploader: string | null) =>
  viewer.isAdmin || (viewer.participantId !== null && uploader === viewer.participantId)

/** What guests (and the host) see while no tree is entered yet. */
export const NO_TREES_HINT = "Noch kein Baum eingetragen – sobald ihr beim ersten Baum seid, geht's los."

const ALLOWED: Record<RoundStatus, RoundStatus[]> = {
  setup: ['active'],
  active: ['setup', 'finished'],
  finished: ['active'],
}

export function canTransition(
  from: RoundStatus,
  to: RoundStatus,
  // Trees are not required to start: the host can add them while the round runs
  counts: { criteriaCount: number },
): { ok: true } | { ok: false; reason: string } {
  if (!ALLOWED[from].includes(to)) return { ok: false, reason: 'Dieser Statuswechsel ist nicht möglich.' }
  if (to === 'active' && counts.criteriaCount === 0) {
    return { ok: false, reason: 'Leg zuerst mindestens ein Bewertungskriterium an.' }
  }
  return { ok: true }
}
