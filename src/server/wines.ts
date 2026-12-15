import { and, asc, eq, max } from 'drizzle-orm'
import type { Db } from '@/db/types'
import { tastings, wines } from '@/db/schema'
import { moveInOrder } from '@/lib/tasting/order'
import type { TastingStatus } from '@/lib/tasting/rules'
import type { Direction, WineInput } from '@/lib/validation'
import { scoped } from './scoped'
import { assertStructureEditable } from './structure'

export type Wine = typeof wines.$inferSelect

export type WineFields = WineInput

export async function listWines(db: Db, tastingId: string): Promise<Wine[]> {
  return db.select().from(wines).where(eq(wines.tastingId, tastingId)).orderBy(asc(wines.position))
}

export async function countWines(db: Db, tastingId: string): Promise<number> {
  return db.$count(wines, eq(wines.tastingId, tastingId))
}

export async function getWineByPosition(db: Db, tastingId: string, position: number): Promise<Wine | null> {
  const [wine] = await db
    .select()
    .from(wines)
    .where(and(eq(wines.tastingId, tastingId), eq(wines.position, position)))
  return wine ?? null
}

export async function getWineById(db: Db, tastingId: string, wineId: string): Promise<Wine | null> {
  const [wine] = await db
    .select()
    .from(wines)
    .where(scoped(wines, tastingId, wineId))
  return wine ?? null
}

/**
 * Locks the tasting row until the transaction ends, so addWine, deleteWine and moveWine of one
 * tasting run one after another (they all renumber or append positions). Uses FOR NO KEY UPDATE so guests
 * joining (FK inserts, FOR KEY SHARE) are not blocked. Returns the status, or null if unknown.
 */
async function lockTasting(tx: Db, tastingId: string): Promise<TastingStatus | null> {
  const [row] = await tx
    .select({ status: tastings.status })
    .from(tastings)
    .where(eq(tastings.id, tastingId))
    .for('no key update')
  return row?.status ?? null
}

export async function addWine(db: Db, tastingId: string, input: WineFields): Promise<Wine> {
  return db.transaction(async (tx) => {
    await lockTasting(tx, tastingId)
    const [{ last }] = await tx
      .select({ last: max(wines.position) })
      .from(wines)
      .where(eq(wines.tastingId, tastingId))
    const [wine] = await tx
      .insert(wines)
      .values({ tastingId, position: (last ?? 0) + 1, ...input })
      .returning()
    return wine
  })
}

export async function updateWine(db: Db, tastingId: string, wineId: string, input: WineFields): Promise<void> {
  await db
    .update(wines)
    .set(input)
    .where(scoped(wines, tastingId, wineId))
}

/**
 * Assigns positions 1..n in the given order. Goes through negative intermediate values
 * so UNIQUE(tasting_id, position) is never violated in between.
 */
async function renumber(tx: Db, orderedIds: string[]): Promise<void> {
  for (const [i, id] of orderedIds.entries()) {
    await tx.update(wines).set({ position: -(i + 1) }).where(eq(wines.id, id))
  }
  for (const [i, id] of orderedIds.entries()) {
    await tx.update(wines).set({ position: i + 1 }).where(eq(wines.id, id))
  }
}

async function orderedIds(tx: Db, tastingId: string, lockRows = false): Promise<string[]> {
  const query = tx
    .select({ id: wines.id })
    .from(wines)
    .where(eq(wines.tastingId, tastingId))
    .orderBy(asc(wines.position))
  const rows = await (lockRows ? query.for('update') : query)
  return rows.map((r) => r.id)
}

export async function deleteWine(db: Db, tastingId: string, wineId: string): Promise<void> {
  await db.transaction(async (tx) => {
    await lockTasting(tx, tastingId)
    await assertStructureEditable(tx, tastingId)
    const deleted = await tx
      .delete(wines)
      .where(scoped(wines, tastingId, wineId))
      .returning({ id: wines.id })
    if (deleted.length === 0) return
    await renumber(tx, await orderedIds(tx, tastingId))
  })
}

export async function moveWine(
  db: Db,
  tastingId: string,
  wineId: string,
  direction: Direction,
): Promise<void> {
  // Allowed in every phase: wines are often poured in a different order than planned.
  // Ratings belong to the wine id, so they move along with it.
  await db.transaction(async (tx) => {
    await lockTasting(tx, tastingId)
    const ids = moveInOrder(await orderedIds(tx, tastingId), wineId, direction)
    if (ids) await renumber(tx, ids)
  })
}
