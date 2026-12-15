import { and, count, eq, notInArray, sql } from 'drizzle-orm'
import type { Db } from '@/db/types'
import { ratingCriteria, ratingValues, ratings, rounds, trees } from '@/db/schema'
import { ratingState, type RingState } from '@/lib/runde/progress'
import { canRate } from '@/lib/runde/rules'

type RatingInput = { participantId: string; treeId: string; values: Record<string, number>; praise: string | null }

async function writeRating(tx: Db, input: RatingInput): Promise<void> {
  const [rating] = await tx
    .insert(ratings)
    .values({ participantId: input.participantId, treeId: input.treeId, praise: input.praise })
    .onConflictDoUpdate({
      target: [ratings.participantId, ratings.treeId],
      set: { praise: input.praise, updatedAt: sql`now()` },
    })
    .returning({ id: ratings.id })
  const entries = Object.entries(input.values)
  if (entries.length === 0) {
    await tx.delete(ratingValues).where(eq(ratingValues.ratingId, rating.id))
    return
  }
  // One statement instead of delete-all + insert: the CTE drops values of criteria missing from this save
  // (Postgres runs a data-modifying CTE even if nothing reads it), the insert upserts the rest – different rows
  const criterionIds = entries.map(([criterionId]) => criterionId)
  const stale = tx.$with('stale').as(
    tx
      .delete(ratingValues)
      .where(and(eq(ratingValues.ratingId, rating.id), notInArray(ratingValues.criterionId, criterionIds)))
      .returning({ id: ratingValues.id }),
  )
  await tx
    .with(stale)
    .insert(ratingValues)
    .values(entries.map(([criterionId, value]) => ({ ratingId: rating.id, criterionId, value })))
    .onConflictDoUpdate({
      target: [ratingValues.ratingId, ratingValues.criterionId],
      set: { value: sql`excluded.value` },
    })
}

/** Stores a rating without any checks – guests save through saveGuestRating. */
export async function saveRating(db: Db, input: RatingInput): Promise<void> {
  await db.transaction((tx) => writeRating(tx, input))
}

export type GuestRatingResult =
  /** total: number of trees now, to send the guest on to the next one */
  | { ok: true; position: number; total: number }
  | { ok: false; reason: 'paused' | 'finished' | 'tree_gone' | 'moved' }

/**
 * A guest saves the rating for the tree shown as number `shownPosition`. Status and number are checked in
 * the same transaction as the write, with the round row locked FOR SHARE: a status change
 * (setRoundStatus, FOR UPDATE) or a reorder (addTree, moveTree, deleteTree –
 * FOR NO KEY UPDATE) either commits first and is seen here, or waits until this rating is committed.
 * Guests saving at the same time don't block each other.
 */
export async function saveGuestRating(
  db: Db,
  input: RatingInput & { roundId: string; shownPosition: number },
): Promise<GuestRatingResult> {
  return db.transaction(async (tx) => {
    const [round] = await tx
      .select({ status: rounds.status })
      .from(rounds)
      .where(eq(rounds.id, input.roundId))
      .for('share')
    if (!round) return { ok: false, reason: 'tree_gone' } as const
    if (round.status === 'finished') return { ok: false, reason: 'finished' } as const
    if (!canRate(round.status)) return { ok: false, reason: 'paused' } as const

    // A statement of its own after the lock: under READ COMMITTED it sees what a reorder committed meanwhile
    const [tree] = await tx
      .select({ position: trees.position, total: tx.$count(trees, eq(trees.roundId, input.roundId)) })
      .from(trees)
      .where(and(eq(trees.id, input.treeId), eq(trees.roundId, input.roundId)))
    if (!tree) return { ok: false, reason: 'tree_gone' } as const
    // Reordered since the page was rendered: the glass in front of the guest is another tree
    if (tree.position !== input.shownPosition) return { ok: false, reason: 'moved' } as const

    await writeRating(tx, input)
    return { ok: true, position: tree.position, total: tree.total } as const
  })
}

/** One query: the rating row repeats once per value (once with null values when it has none). */
export async function getRating(db: Db, participantId: string, treeId: string) {
  const rows = await db
    .select({ praise: ratings.praise, criterionId: ratingValues.criterionId, value: ratingValues.value })
    .from(ratings)
    .leftJoin(ratingValues, eq(ratingValues.ratingId, ratings.id))
    .where(and(eq(ratings.participantId, participantId), eq(ratings.treeId, treeId)))
  if (rows.length === 0) return null
  const values: Record<string, number> = {}
  for (const row of rows) if (row.criterionId !== null && row.value !== null) values[row.criterionId] = row.value
  return { praise: rows[0].praise, values }
}

/**
 * Values of deleted criteria go away via cascade – the count is enough to check completeness.
 * One query: the criteria count rides along as a subquery.
 */
export async function getParticipantProgress(
  db: Db,
  roundId: string,
  participantId: string,
): Promise<Map<string, RingState>> {
  const rows = await db
    .select({
      treeId: ratings.treeId,
      valueCount: count(ratingValues.id),
      criteriaCount: db.$count(ratingCriteria, eq(ratingCriteria.roundId, roundId)),
    })
    .from(ratings)
    .leftJoin(ratingValues, eq(ratingValues.ratingId, ratings.id))
    .where(eq(ratings.participantId, participantId))
    .groupBy(ratings.treeId)
  return new Map(rows.map((r) => [r.treeId, ratingState(r.valueCount, r.criteriaCount)]))
}
