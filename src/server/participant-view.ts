import type { Db } from '@/db/types'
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
  db: Db,
  round: Pick<Round, 'id' | 'code'>,
  participantId: string,
): Promise<TreeListItem[]> {
  const [treeRows, progress] = await Promise.all([
    listTrees(db, round.id),
    getParticipantProgress(db, round.id, participantId),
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
