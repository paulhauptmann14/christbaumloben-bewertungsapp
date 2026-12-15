import type { Sb } from '@/db/supabase'
import type { Database } from '@/db/database.types'
import type { Direction, TreeInput } from '@/lib/validation'
import { check, countOf, unwrap, unwrapRequired } from './errors'

type TreeRow = Database['public']['Tables']['tree']['Row']

export type Tree = {
  id: string
  roundId: string
  position: number
  name: string
  species: TreeRow['species']
  heightCm: number | null
  description: string | null
  photoPath: string | null
}

export type TreeFields = TreeInput

export const toTree = (row: TreeRow): Tree => ({
  id: row.id,
  roundId: row.round_id,
  position: row.position,
  name: row.name,
  species: row.species,
  heightCm: row.height_cm,
  description: row.description,
  photoPath: row.photo_path,
})

export async function listTrees(sb: Sb, roundId: string): Promise<Tree[]> {
  const rows = unwrapRequired(await sb.from('tree').select('*').eq('round_id', roundId).order('position', { ascending: true }))
  return rows.map(toTree)
}

export async function countTrees(sb: Sb, roundId: string): Promise<number> {
  return countOf(await sb.from('tree').select('id', { count: 'exact', head: true }).eq('round_id', roundId))
}

export async function getTreeByPosition(sb: Sb, roundId: string, position: number): Promise<Tree | null> {
  const row = unwrap(await sb.from('tree').select('*').eq('round_id', roundId).eq('position', position).maybeSingle())
  return row ? toTree(row) : null
}

export async function getTreeById(sb: Sb, roundId: string, treeId: string): Promise<Tree | null> {
  const row = unwrap(await sb.from('tree').select('*').eq('id', treeId).eq('round_id', roundId).maybeSingle())
  return row ? toTree(row) : null
}

/** Appended as the last number, in any status (add_tree serializes with the other tree changes of the round). */
export async function addTree(sb: Sb, roundId: string, input: TreeFields): Promise<Tree> {
  return toTree(
    unwrapRequired(
      await sb.rpc('add_tree', {
        p_round_id: roundId,
        p_fields: {
          name: input.name,
          species: input.species,
          heightCm: input.heightCm,
          description: input.description,
        },
      }),
    ),
  )
}

export async function updateTree(sb: Sb, roundId: string, treeId: string, input: TreeFields): Promise<void> {
  check(
    await sb
      .from('tree')
      .update({ name: input.name, species: input.species, height_cm: input.heightCm, description: input.description })
      .eq('id', treeId)
      .eq('round_id', roundId),
  )
}

/**
 * Setup only (StructureLockedError otherwise); the remaining trees are renumbered 1..n.
 * Returns the deleted tree's photo path (null: none) – the caller removes the object from Storage.
 */
export async function deleteTree(sb: Sb, roundId: string, treeId: string): Promise<string | null> {
  return unwrap(await sb.rpc('delete_tree', { p_round_id: roundId, p_tree_id: treeId }))
}

/** Photo paths of all trees of a round (to remove the objects before the rows disappear with the round). */
export async function listPhotoPaths(sb: Sb, roundId: string): Promise<string[]> {
  const rows = unwrapRequired(
    await sb.from('tree').select('photo_path').eq('round_id', roundId).not('photo_path', 'is', null),
  )
  return rows.flatMap((row) => (row.photo_path ? [row.photo_path] : []))
}

export async function moveTree(
  sb: Sb,
  roundId: string,
  treeId: string,
  direction: Direction,
): Promise<void> {
  // Allowed in every phase: trees are often poured in a different order than planned.
  // Ratings belong to the tree id, so they move along with it.
  unwrap(await sb.rpc('move_tree', { p_round_id: roundId, p_tree_id: treeId, p_direction: direction }))
}
