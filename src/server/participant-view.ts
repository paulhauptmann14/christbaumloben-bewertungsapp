import type { Sb } from '@/db/supabase'
import { treeTitle } from '@/lib/runde/display'
import type { RingState } from '@/lib/runde/progress'
import { getParticipantProgress } from './ratings'
import type { Round } from './rounds'
import { listTrees } from './trees'

export type TreeListItem = {
  position: number
  title: string
  /** "Nordmanntanne · 2,20 m" */
  facts: string | null
  description: string | null
  state: RingState
  href: string
}

export async function getTreeListItems(
  sb: Sb,
  round: Pick<Round, 'id' | 'code'>,
  participantId: string,
): Promise<TreeListItem[]> {
  const [treeRows, progress] = await Promise.all([
    listTrees(sb, round.id),
    getParticipantProgress(sb, round.id, participantId),
  ])
  return treeRows.map((tree) => {
    return {
      position: tree.position,
      ...treeTitle(tree),
      state: progress.get(tree.id) ?? 'open',
      href: `/runde/${round.code}/baum/${tree.position}`,
    }
  })
}
