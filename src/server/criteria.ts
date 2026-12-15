import { asc, count, eq, max } from 'drizzle-orm'
import type { Db } from '@/db/types'
import { participants, ratingCriteria, ratings, rounds } from '@/db/schema'
import { moveInOrder } from '@/lib/runde/order'
import { PRESETS, type PresetKey } from '@/lib/runde/presets'
import { canEditStructure } from '@/lib/runde/rules'
import type { Direction } from '@/lib/validation'
import { scoped } from './scoped'
import { StructureLockedError, assertStructureEditable } from './structure'

export type Criterion = typeof ratingCriteria.$inferSelect

export async function listCriteria(db: Db, roundId: string): Promise<Criterion[]> {
  return db
    .select()
    .from(ratingCriteria)
    .where(eq(ratingCriteria.roundId, roundId))
    .orderBy(asc(ratingCriteria.position))
}

export async function countCriteria(db: Db, roundId: string): Promise<number> {
  return db.$count(ratingCriteria, eq(ratingCriteria.roundId, roundId))
}

/** The criteria rows of a preset for one round (names, weights, positions 1..n). */
export const presetCriteriaRows = (roundId: string, preset: PresetKey) =>
  PRESETS[preset].criteria.map(({ name, weight }, i) => ({ roundId, name, weight, position: i + 1 }))

export async function countRoundRatings(db: Db, roundId: string): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(ratings)
    .innerJoin(participants, eq(ratings.participantId, participants.id))
    .where(eq(participants.roundId, roundId))
  return row.n
}

/**
 * Switches the rating system: sets the scale and replaces ALL criteria with the preset's.
 * Setup only (StructureLockedError otherwise) and only while nobody has rated – replacing the
 * criteria would delete rating values via cascade. Check and change share one transaction
 * with the round row locked, so a concurrent status change or guest rating (saveGuestRating,
 * FOR SHARE) is serialized with it.
 */
export async function applyPreset(
  db: Db,
  roundId: string,
  preset: PresetKey,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  return db.transaction(async (tx) => {
    const [round] = await tx
      .select({ status: rounds.status })
      .from(rounds)
      .where(eq(rounds.id, roundId))
      .for('update')
    if (!round || !canEditStructure(round.status)) throw new StructureLockedError()
    if ((await countRoundRatings(tx, roundId)) > 0) {
      return {
        ok: false,
        reason: 'Es gibt schon Bewertungen. Das Bewertungssystem lässt sich nur ändern, solange noch niemand bewertet hat.',
      } as const
    }
    await tx.update(rounds).set({ scale: PRESETS[preset].scale }).where(eq(rounds.id, roundId))
    await tx.delete(ratingCriteria).where(eq(ratingCriteria.roundId, roundId))
    await tx.insert(ratingCriteria).values(presetCriteriaRows(roundId, preset))
    return { ok: true } as const
  })
}

export async function addCriterion(db: Db, roundId: string, name: string): Promise<Criterion> {
  return db.transaction(async (tx) => {
    await assertStructureEditable(tx, roundId)
    const [{ last }] = await tx
      .select({ last: max(ratingCriteria.position) })
      .from(ratingCriteria)
      .where(eq(ratingCriteria.roundId, roundId))
    const [criterion] = await tx
      .insert(ratingCriteria)
      .values({ roundId, name, position: (last ?? 0) + 1 })
      .returning()
    return criterion
  })
}

export async function renameCriterion(db: Db, roundId: string, criterionId: string, name: string) {
  await db.update(ratingCriteria).set({ name }).where(scoped(ratingCriteria, roundId, criterionId))
}

async function renumber(tx: Db, orderedIds: string[]) {
  for (const [i, id] of orderedIds.entries()) {
    await tx.update(ratingCriteria).set({ position: i + 1 }).where(eq(ratingCriteria.id, id))
  }
}

export async function deleteCriterion(
  db: Db,
  roundId: string,
  criterionId: string,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  return db.transaction(async (tx) => {
    await assertStructureEditable(tx, roundId)
    const ids = (await listCriteria(tx, roundId)).map((c) => c.id)
    if (!ids.includes(criterionId)) return { ok: true } as const
    if (ids.length === 1) return { ok: false, reason: 'Mindestens ein Kriterium wird gebraucht.' } as const
    // rating_value rows go away via ON DELETE CASCADE
    await tx.delete(ratingCriteria).where(scoped(ratingCriteria, roundId, criterionId))
    await renumber(tx, ids.filter((id) => id !== criterionId))
    return { ok: true } as const
  })
}

export async function moveCriterion(
  db: Db,
  roundId: string,
  criterionId: string,
  direction: Direction,
): Promise<void> {
  await db.transaction(async (tx) => {
    await assertStructureEditable(tx, roundId)
    const ids = moveInOrder((await listCriteria(tx, roundId)).map((c) => c.id), criterionId, direction)
    if (ids) await renumber(tx, ids)
  })
}
