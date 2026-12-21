import type { Sb } from '@/db/supabase'
import { treeTitle } from '@/lib/runde/display'
import type { RingState } from '@/lib/runde/progress'
import { getParticipantProgress } from './ratings'
import type { Round } from './rounds'
import { titleThumbUrls } from './tree-photos'
import { listTrees } from './trees'

export type TreeListItem = {
  position: number
  title: string
  /** "Nordmanntanne · 2,20 m" */
  facts: string | null
  description: string | null
  /** Signed URL of the small version of the tree's title photo (its oldest), null without one */
  photoUrl: string | null
  state: RingState
  href: string
}

export async function getTreeListItems(
  sb: Sb,
  round: Pick<Round, 'id' | 'code'>,
  participantId: string,
): Promise<TreeListItem[]> {
  const [treeRows, progress, photos] = await Promise.all([
    listTrees(sb, round.id),
    getParticipantProgress(sb, round.id, participantId),
    titleThumbUrls(sb, round.id),
  ])
  return treeRows.map((tree) => {
    return {
      position: tree.position,
      ...treeTitle(tree),
      photoUrl: photos[tree.id] ?? null,
      state: progress.get(tree.id) ?? 'open',
      href: `/runde/${round.code}/baum/${tree.position}`,
    }
  })
}
