import type { Metadata } from 'next'
import { AutoRefresh } from '@/components/auto-refresh'
import { TableView } from '@/components/table-view'
import { getSupabase } from '@/db/supabase'
import { getJoinUrl } from '@/lib/base-url'
import { requireRound } from '@/lib/data'
import { computeAwards } from '@/lib/runde/awards'
import { joinQrSvg } from '@/lib/qr'
import { countParticipants } from '@/server/participants'
import { countTreeOwners } from '@/server/own-tree'
import { roundLogoUrl } from '@/server/logo'
import { titlePhotoUrls, titleThumbUrls } from '@/server/tree-photos'
import { loadRoundResults } from '@/server/live-results'

export const metadata: Metadata = { title: 'Tisch-Ansicht' }

/** Table view: anyone with the code, no joining – so it shows only counts, never guest names. */
export default async function TablePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  const round = await requireRound(code, '/tisch')

  const joinUrl = await getJoinUrl(round.code)
  // Title photos only (each tree's oldest) – the table view shows no galleries
  const [qrSvg, guests, { results }, logoUrl, photos, owners] = await Promise.all([
    joinQrSvg(joinUrl),
    countParticipants(getSupabase(), round.id),
    loadRoundResults(getSupabase(), round),
    roundLogoUrl(getSupabase(), round),
    // Small versions beside the rings, the full photos on the podium
    round.status === 'finished' ? titlePhotoUrls(getSupabase(), round.id) : titleThumbUrls(getSupabase(), round.id),
    // Owners don't rate their own tree, so fewer ratings make it complete
    countTreeOwners(getSupabase(), round.id),
  ])

  // Special awards only at the end, like the podium
  const nameOf = new Map(results.trees.map((w) => [w.treeId, w.name]))
  const awards =
    round.status === 'finished'
      ? computeAwards(results).map((a) => ({
          title: a.title,
          names: a.treeIds.map((id) => nameOf.get(id)).join(' und '),
          average: a.average,
        }))
      : undefined

  return (
    <>
      {/* Follows the evening: start, progress and the reveal appear without reloading */}
      {/* Slower at the end, but never off: the host can reopen the round, and nobody reloads the big screen */}
      <AutoRefresh intervalMs={round.status === 'finished' ? 30_000 : 5_000} />
      <TableView
        name={round.name}
        description={round.description}
        logoUrl={logoUrl}
        code={round.code}
        status={round.status}
        joinUrl={joinUrl}
        qrSvg={qrSvg}
        guests={guests}
        // Only position, title and count leave the server while round – no scores
        trees={[...results.trees]
          .sort((a, b) => a.position - b.position)
          .map((w) => ({ id: w.treeId, position: w.position, title: w.name, ratingCount: w.ratingCount, owners: owners[w.treeId] ?? 0 }))}
        podium={round.status === 'finished' ? results.trees : null}
        awards={awards}
        scale={round.scale}
        photos={photos}
      />
    </>
  )
}
