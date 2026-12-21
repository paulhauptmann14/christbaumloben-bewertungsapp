import type { Metadata } from 'next'
import { ResultsExports } from '@/components/admin/results-exports'
import { AutoRefresh } from '@/components/auto-refresh'
import { ResultsSection } from '@/components/results-section'
import { getSupabase } from '@/db/supabase'
import { getAdminRound } from '@/lib/data'
import { photoFilename, photosZipFilename } from '@/lib/runde/photo-names'
import { photoGalleries } from '@/server/tree-photos'
import { listTrees } from '@/server/trees'

export const metadata: Metadata = { title: 'Ergebnisse · Verwaltung' }

export default async function AdminResultsPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  const round = await getAdminRound(code)
  const [trees, galleries] = await Promise.all([
    listTrees(getSupabase(), round.id),
    photoGalleries(getSupabase(), round.id, { isAdmin: true, participantId: null }),
  ])
  const photos = trees.flatMap((tree) =>
    (galleries[tree.id]?.photos ?? []).map(({ url }, i) => ({ name: photoFilename(tree, i + 1), url })),
  )
  return (
    <>
      {round.status !== 'finished' && <AutoRefresh />}
      <ResultsExports
        code={round.code}
        finished={round.status === 'finished'}
        photos={photos}
        photoCount={Object.values(galleries).reduce((sum, g) => sum + g.count, 0)}
        photosFilename={photosZipFilename(round.name)}
      />
      <ResultsSection round={round} isAdmin />
    </>
  )
}
