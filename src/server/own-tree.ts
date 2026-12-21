import type { Sb } from '@/db/supabase'
import { raise, unwrap, unwrapRequired } from './errors'

/**
 * "Das ist mein Baum": a guest marks at most one tree of the round as their own. It counts as visited, and
 * the database leaves the guest's rating of it out of the results (load_round_ratings, tree_praise).
 */

export type OwnTreeResult = { ok: true } | { ok: false; reason: 'paused' | 'finished' | 'tree_gone' }

/** `treeId` null takes the mark back. Status and tree are checked in the transaction (set_own_tree). */
export async function setOwnTree(sb: Sb, roundId: string, participantId: string, treeId: string | null): Promise<OwnTreeResult> {
  const { data, error } = await sb.rpc('set_own_tree', {
    p_round_id: roundId,
    p_participant_id: participantId,
    // The generated type has no null; the function takes it (mark taken back)
    p_tree_id: treeId as string,
  })
  if (error) raise(error)
  return data as OwnTreeResult
}

export async function getOwnTreeId(sb: Sb, roundId: string, participantId: string): Promise<string | null> {
  const row = unwrap(
    await sb.from('participant').select('own_tree_id').eq('id', participantId).eq('round_id', roundId).maybeSingle(),
  )
  return row?.own_tree_id ?? null
}

/** How many guests call each tree their own, by tree ID – they won't rate it. Counts only, no names. */
export async function countTreeOwners(sb: Sb, roundId: string): Promise<Record<string, number>> {
  const rows = unwrapRequired(
    await sb.from('participant').select('own_tree_id').eq('round_id', roundId).not('own_tree_id', 'is', null),
  )
  const owners: Record<string, number> = {}
  for (const { own_tree_id: id } of rows) if (id) owners[id] = (owners[id] ?? 0) + 1
  return owners
}
