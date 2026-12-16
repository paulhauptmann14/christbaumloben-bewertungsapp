import type { Sb } from '@/db/supabase'
import { computeResults, type Results, type ResultsInput } from '@/lib/runde/results'
import { listCriteria } from './criteria'
import { raise } from './errors'
import { listTrees } from './trees'

export async function loadResultsInput(sb: Sb, roundId: string): Promise<ResultsInput> {
  const [treeRows, criteriaRows, ratingsRes] = await Promise.all([
    listTrees(sb, roundId),
    listCriteria(sb, roundId),
    // Grouped in the database and returned as one value: a flat list of rating values would be cut at
    // PostgREST's 1000 rows (10 trees x 20 guests x 6 criteria is more)
    sb.rpc('load_round_ratings', { p_round_id: roundId }),
  ])
  if (ratingsRes.error) raise(ratingsRes.error)

  return {
    trees: treeRows,
    criteria: criteriaRows.map(({ id, name, position, weight, bonus }) => ({ id, name, position, weight, bonus })),
    ratings: ratingsRes.data as ResultsInput['ratings'],
  }
}

/** Results plus the input they were computed from (for callers that derive more from it). */
export async function loadResultsWithInput(
  sb: Sb,
  roundId: string,
): Promise<{ input: ResultsInput; results: Results }> {
  const input = await loadResultsInput(sb, roundId)
  return { input, results: computeResults(input) }
}

export async function loadResults(sb: Sb, roundId: string): Promise<Results> {
  return (await loadResultsWithInput(sb, roundId)).results
}

/**
 * Praise per tree, deliberately without any reference to the author. Sorted by the random rating ID
 * (in tree_praise) so the order doesn't reveal who wrote what either.
 */
export async function listTreePraise(sb: Sb, roundId: string): Promise<Record<string, string[]>> {
  const { data, error } = await sb.rpc('tree_praise', { p_round_id: roundId })
  if (error) raise(error)
  return data as Record<string, string[]>
}
