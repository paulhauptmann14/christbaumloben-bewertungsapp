import { and, asc, eq, max } from 'drizzle-orm'
import type { Db } from '@/db/types'
import { rounds, trees } from '@/db/schema'
import { moveInOrder } from '@/lib/runde/order'
import type { RoundStatus } from '@/lib/runde/rules'
import type { Direction, TreeInput } from '@/lib/validation'
import { scoped } from './scoped'
import { assertStructureEditable } from './structure'

export type Tree = typeof trees.$inferSelect

export type TreeFields = TreeInput

export async function listTrees(db: Db, roundId: string): Promise<Tree[]> {
  return db.select().from(trees).where(eq(trees.roundId, roundId)).orderBy(asc(trees.position))
}

export async function countTrees(db: Db, roundId: string): Promise<number> {
  return db.$count(trees, eq(trees.roundId, roundId))
}

export async function getTreeByPosition(db: Db, roundId: string, position: number): Promise<Tree | null> {
  const [tree] = await db
    .select()
    .from(trees)
    .where(and(eq(trees.roundId, roundId), eq(trees.position, position)))
  return tree ?? null
}

export async function getTreeById(db: Db, roundId: string, treeId: string): Promise<Tree | null> {
  const [tree] = await db
    .select()
    .from(trees)
    .where(scoped(trees, roundId, treeId))
  return tree ?? null
}

/**
 * Locks the round row until the transaction ends, so addTree, deleteTree and moveTree of one
 * round run one after another (they all renumber or append positions). Uses FOR NO KEY UPDATE so guests
 * joining (FK inserts, FOR KEY SHARE) are not blocked. Returns the status, or null if unknown.
 */
async function lockRound(tx: Db, roundId: string): Promise<RoundStatus | null> {
  const [row] = await tx
    .select({ status: rounds.status })
    .from(rounds)
    .where(eq(rounds.id, roundId))
    .for('no key update')
  return row?.status ?? null
}

export async function addTree(db: Db, roundId: string, input: TreeFields): Promise<Tree> {
  return db.transaction(async (tx) => {
    await lockRound(tx, roundId)
    const [{ last }] = await tx
      .select({ last: max(trees.position) })
      .from(trees)
      .where(eq(trees.roundId, roundId))
    const [tree] = await tx
      .insert(trees)
      .values({ roundId, position: (last ?? 0) + 1, ...input })
      .returning()
    return tree
  })
}

export async function updateTree(db: Db, roundId: string, treeId: string, input: TreeFields): Promise<void> {
  await db
    .update(trees)
    .set(input)
    .where(scoped(trees, roundId, treeId))
}

/**
 * Assigns positions 1..n in the given order. Goes through negative intermediate values
 * so UNIQUE(round_id, position) is never violated in between.
 */
async function renumber(tx: Db, orderedIds: string[]): Promise<void> {
  for (const [i, id] of orderedIds.entries()) {
    await tx.update(trees).set({ position: -(i + 1) }).where(eq(trees.id, id))
  }
  for (const [i, id] of orderedIds.entries()) {
    await tx.update(trees).set({ position: i + 1 }).where(eq(trees.id, id))
  }
}

async function orderedIds(tx: Db, roundId: string, lockRows = false): Promise<string[]> {
  const query = tx
    .select({ id: trees.id })
    .from(trees)
    .where(eq(trees.roundId, roundId))
    .orderBy(asc(trees.position))
  const rows = await (lockRows ? query.for('update') : query)
  return rows.map((r) => r.id)
}

export async function deleteTree(db: Db, roundId: string, treeId: string): Promise<void> {
  await db.transaction(async (tx) => {
    await lockRound(tx, roundId)
    await assertStructureEditable(tx, roundId)
    const deleted = await tx
      .delete(trees)
      .where(scoped(trees, roundId, treeId))
      .returning({ id: trees.id })
    if (deleted.length === 0) return
    await renumber(tx, await orderedIds(tx, roundId))
  })
}

export async function moveTree(
  db: Db,
  roundId: string,
  treeId: string,
  direction: Direction,
): Promise<void> {
  // Allowed in every phase: trees are often poured in a different order than planned.
  // Ratings belong to the tree id, so they move along with it.
  await db.transaction(async (tx) => {
    await lockRound(tx, roundId)
    const ids = moveInOrder(await orderedIds(tx, roundId), treeId, direction)
    if (ids) await renumber(tx, ids)
  })
}
