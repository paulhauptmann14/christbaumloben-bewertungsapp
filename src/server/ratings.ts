import type { Sb } from '@/db/supabase'
import { ratingState, type RingState } from '@/lib/runde/progress'
import { countCriteria } from './criteria'
import { raise, unwrap, unwrapRequired } from './errors'
import { getOwnTreeId } from './own-tree'

type RatingInput = {
  participantId: string
  treeId: string
  values: Record<string, number>
  praise: string | null
  /** Cumulative drinks of the guest at rating time; null = not given */
  beer: number | null
  schnaps: number | null
  /** Optional names of the drinks at this tree */
  beerName: string | null
  schnapsName: string | null
}

export type GuestRatingResult =
  /** total: number of trees now, to send the guest on to the next one */
  | { ok: true; position: number; total: number }
  | { ok: false; reason: 'paused' | 'finished' | 'tree_gone' | 'moved' | 'incomplete' }

/**
 * A guest saves the rating for the tree shown as number `shownPosition`. Status, number and completeness
 * are checked in the same transaction as the write (save_rating, round row locked FOR SHARE): a status
 * change or a reorder either commits first and is seen here, or waits until this rating is committed.
 * Guests saving at the same time don't block each other.
 */
export async function saveGuestRating(
  sb: Sb,
  input: RatingInput & { roundId: string; shownPosition: number },
): Promise<GuestRatingResult> {
  const { data, error } = await sb.rpc('save_rating', {
    p_round_id: input.roundId,
    p_participant_id: input.participantId,
    p_tree_id: input.treeId,
    p_shown_position: input.shownPosition,
    // The generated type has no null; the function takes it (praise is optional)
    p_praise: input.praise as string,
    p_values: input.values,
    // Same for the drink counts (optional)
    p_beer: input.beer as number,
    p_schnaps: input.schnaps as number,
    // And the names (null = not given)
    p_beer_name: input.beerName as string,
    p_schnaps_name: input.schnapsName as string,
  })
  if (error) raise(error)
  const result = data as
    | { ok: true; position: number; total: number }
    | { ok: false; reason: Extract<GuestRatingResult, { ok: false }>['reason'] }
  return result.ok
    ? { ok: true, position: result.position, total: result.total }
    : { ok: false, reason: result.reason }
}

export async function getRating(sb: Sb, participantId: string, treeId: string) {
  const row = unwrap(
    await sb
      .from('rating')
      .select('praise, beer, schnaps, beer_name, schnaps_name, rating_value(criterion_id, value)')
      .eq('participant_id', participantId)
      .eq('tree_id', treeId)
      .maybeSingle(),
  )
  if (!row) return null
  const values: Record<string, number> = {}
  for (const v of row.rating_value) values[v.criterion_id] = v.value
  return {
    praise: row.praise,
    values,
    beer: row.beer,
    schnaps: row.schnaps,
    beerName: row.beer_name,
    schnapsName: row.schnaps_name,
  }
}

/** The guest's drinks so far (highest count of each kind over their ratings), to prefill the next tree. */
export async function getLastDrinks(
  sb: Sb,
  participantId: string,
): Promise<{ beer: number | null; schnaps: number | null } | null> {
  // Counts are cumulative, so the highest one is the latest state – even after re-saving an earlier tree
  const rows = unwrapRequired(
    await sb
      .from('rating')
      .select('beer, schnaps')
      .eq('participant_id', participantId)
      .or('beer.not.is.null,schnaps.not.is.null'),
  )
  if (rows.length === 0) return null
  const highest = (xs: (number | null)[]) => {
    const given = xs.filter((x): x is number => x !== null)
    return given.length > 0 ? Math.max(...given) : null
  }
  return { beer: highest(rows.map((r) => r.beer)), schnaps: highest(rows.map((r) => r.schnaps)) }
}

/**
 * Values of deleted criteria go away via cascade – the count is enough to check completeness.
 * The guest's own tree is 'own', whether or not they rated it before.
 */
export async function getParticipantProgress(
  sb: Sb,
  roundId: string,
  participantId: string,
): Promise<Map<string, RingState>> {
  const [countsRes, criteriaCount, ownTreeId] = await Promise.all([
    sb.rpc('rating_value_counts', { p_round_id: roundId, p_participant_id: participantId }),
    countCriteria(sb, roundId),
    getOwnTreeId(sb, roundId, participantId),
  ])
  if (countsRes.error) raise(countsRes.error)
  const rows = countsRes.data as { treeId: string; valueCount: number }[]
  const progress = new Map<string, RingState>(rows.map((r) => [r.treeId, ratingState(r.valueCount, criteriaCount)]))
  if (ownTreeId) progress.set(ownTreeId, 'own')
  return progress
}
