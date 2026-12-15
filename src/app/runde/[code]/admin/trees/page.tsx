import type { Metadata } from 'next'
import { TreeManager } from '@/components/admin/tree-manager'
import { getSupabase } from '@/db/supabase'
import { getAdminRound } from '@/lib/data'
import { canAddTree, canEditStructure } from '@/lib/runde/rules'
import { signedPhotoUrls } from '@/server/photos'
import { listTrees } from '@/server/trees'

export const metadata: Metadata = { title: 'Bäume · Verwaltung' }

export default async function TreesPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  const round = await getAdminRound(code)
  const trees = await listTrees(getSupabase(), round.id)
  const photos = await signedPhotoUrls(getSupabase(), trees.flatMap((t) => (t.photoPath ? [t.photoPath] : [])))
  return (
    <TreeManager
      code={round.code}
      locked={!canEditStructure(round.status)}
      canAdd={canAddTree(round.status)}
      trees={trees.map(({ id, position, name, species, heightCm, description, photoPath }) => ({
        id,
        position,
        name,
        species,
        heightCm,
        description,
        photoUrl: (photoPath && photos[photoPath]) || null,
      }))}
    />
  )
}
