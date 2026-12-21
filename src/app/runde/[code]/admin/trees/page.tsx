import type { Metadata } from 'next'
import { TreeManager } from '@/components/admin/tree-manager'
import { getSupabase } from '@/db/supabase'
import { getAdminRound } from '@/lib/data'
import { canAddPhoto, canAddTree, canEditStructure } from '@/lib/runde/rules'
import { photoGalleries, titleThumbUrls } from '@/server/tree-photos'
import { listTrees } from '@/server/trees'

export const metadata: Metadata = { title: 'Bäume · Verwaltung' }

export default async function TreesPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  const round = await getAdminRound(code)
  const [trees, galleries, thumbs] = await Promise.all([
    listTrees(getSupabase(), round.id),
    // The organizer may delete every photo, guests' included
    photoGalleries(getSupabase(), round.id, { isAdmin: true, participantId: null }),
    titleThumbUrls(getSupabase(), round.id),
  ])
  return (
    <TreeManager
      code={round.code}
      locked={!canEditStructure(round.status)}
      canAdd={canAddTree(round.status)}
      canAddPhotos={canAddPhoto(round.status)}
      trees={trees.map(({ id, position, name, species, heightCm, description }) => {
        const gallery = galleries[id] ?? { count: 0, photos: [] }
        return {
          id,
          position,
          name,
          species,
          heightCm,
          description,
          photoUrl: thumbs[id] ?? null,
          gallery,
        }
      })}
    />
  )
}
