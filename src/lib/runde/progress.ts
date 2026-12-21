/** `own`: the guest's own tree ("Das ist mein Baum") – visited, but not theirs to rate */
export type RingState = 'open' | 'incomplete' | 'done' | 'own'

export const RING_STATE_TEXT: Record<RingState, string> = {
  open: 'offen',
  incomplete: 'ergänzen',
  done: 'bewertet',
  own: 'eigener Baum',
}

/** A rating counts once it has a value for every criterion; no rating at all (undefined) is still open. */
export function ratingState(valueCount: number | undefined, criteriaCount: number): RingState {
  if (valueCount === undefined) return 'open'
  return valueCount >= criteriaCount ? 'done' : 'incomplete'
}

type Items = readonly { state: RingState }[]

/** Nothing left to do at this tree: fully rated, or the guest's own */
export const isDone = (state: RingState) => state === 'done' || state === 'own'

/** How many trees in a list the guest is done with */
export function countDone(items: Items): number {
  return items.filter((item) => isDone(item.state)).length
}

const hasOwn = (items: Items) => items.some((item) => item.state === 'own')

/** "bewertet", or "besucht" once an own tree is among them (that one is not rated) */
export const progressVerb = (items: Items) => (hasOwn(items) ? 'besucht' : 'bewertet')

/** "3 von 5 bewertet" */
export const progressText = (items: Items) => `${countDone(items)} von ${items.length} ${progressVerb(items)}`

/** Shown when a guest is done with every tree */
export const allDoneText = (items: Items) =>
  `${hasOwn(items) ? 'Du warst bei allen Bäumen.' : 'Alles bewertet.'} Das Ergebnis steht fest, wenn der Organisator beendet.`
