import { and, asc, eq, isNotNull } from 'drizzle-orm'
import type { Db } from '@/db/types'
import { ratingValues, ratings, trees } from '@/db/schema'
import { computeResults, type Results, type ResultsInput } from '@/lib/runde/results'
import { listCriteria } from './criteria'
import { listTrees } from './trees'

export async function loadResultsInput(db: Db, roundId: string): Promise<ResultsInput> {
  const [treeRows, criteriaRows, valueRows] = await Promise.all([
    listTrees(db, roundId),
    listCriteria(db, roundId),
    db
      .select({
        participantId: ratings.participantId,
        treeId: ratings.treeId,
        criterionId: ratingValues.criterionId,
        value: ratingValues.value,
      })
      .from(ratingValues)
      .innerJoin(ratings, eq(ratingValues.ratingId, ratings.id))
      .innerJoin(trees, eq(ratings.treeId, trees.id))
      .where(eq(trees.roundId, roundId)),
  ])

  const grouped = new Map<string, ResultsInput['ratings'][number]>()
  for (const row of valueRows) {
    const key = `${row.participantId}:${row.treeId}`
    const entry = grouped.get(key) ?? { participantId: row.participantId, treeId: row.treeId, values: {} }
    entry.values[row.criterionId] = row.value
    grouped.set(key, entry)
  }

  return {
    trees: treeRows,
    criteria: criteriaRows.map(({ id, name, position, weight }) => ({ id, name, position, weight })),
    ratings: [...grouped.values()],
  }
}

/** Results plus the input they were computed from (for callers that derive more from it). */
export async function loadResultsWithInput(
  db: Db,
  roundId: string,
): Promise<{ input: ResultsInput; results: Results }> {
  const input = await loadResultsInput(db, roundId)
  return { input, results: computeResults(input) }
}

export async function loadResults(db: Db, roundId: string): Promise<Results> {
  return (await loadResultsWithInput(db, roundId)).results
}

/**
 * Praise per tree, deliberately without any reference to the author. Sorted by the random rating ID
 * so the order doesn't reveal who wrote what either.
 */
export async function listTreePraise(db: Db, roundId: string): Promise<Record<string, string[]>> {
  const rows = await db
    .select({ treeId: ratings.treeId, praise: ratings.praise })
    .from(ratings)
    .innerJoin(trees, eq(ratings.treeId, trees.id))
    .where(and(eq(trees.roundId, roundId), isNotNull(ratings.praise)))
    .orderBy(asc(ratings.id))

  const praise: Record<string, string[]> = {}
  for (const row of rows) {
    if (row.praise) (praise[row.treeId] ??= []).push(row.praise)
  }
  return praise
}
