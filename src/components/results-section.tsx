import { ResultsView } from '@/components/results-view'
import { getSupabase } from '@/db/supabase'
import { computeDrinks } from '@/lib/runde/drinks'
import { computeReview } from '@/lib/runde/review'
import { canSeePraise, canSeeResults } from '@/lib/runde/rules'
import { computeStats } from '@/lib/runde/stats'
import { getOwnTreeId } from '@/server/own-tree'
import { listParticipantNames } from '@/server/participants'
import { loadRoundResults } from '@/server/live-results'
import { listTreePraise } from '@/server/results-data'
import type { Round } from '@/server/rounds'
import { photoGalleries, titleThumbUrls } from '@/server/tree-photos'

/**
 * `reviewFor`: undefined = no review (admin area), null = group part only (not a guest),
 * participant ID = personal review. Only computed once the round is finished.
 * `withStats`: "Zahlen & Diagramme" (with guest names) – only on the results page, only once finished.
 */
export async function ResultsSection({
  round,
  isAdmin,
  reviewFor,
  withStats = false,
}: {
  round: Round
  isAdmin: boolean
  reviewFor?: string | null
  withStats?: boolean
}) {
  if (!canSeeResults(round.status, isAdmin)) {
    return <p className="mt-10 text-muted-foreground">Die Ergebnisse erscheinen, sobald die Runde läuft.</p>
  }
  const finished = round.status === 'finished'
  const [{ input, results }, praise, galleries, thumbs, names, ownTreeId] = await Promise.all([
    loadRoundResults(getSupabase(), round),
    // Praise aren't loaded at all before the end
    canSeePraise(round.status) ? listTreePraise(getSupabase(), round.id) : undefined,
    // Shown only, nothing to delete here
    photoGalleries(getSupabase(), round.id, { isAdmin: false, participantId: null }),
    titleThumbUrls(getSupabase(), round.id),
    // Guest names are loaded for the statistics only, and only the title holders reach the page
    finished && withStats ? listParticipantNames(getSupabase(), round.id) : undefined,
    finished && reviewFor ? getOwnTreeId(getSupabase(), round.id, reviewFor) : null,
  ])
  const review = finished && reviewFor !== undefined ? computeReview(input, results, reviewFor, ownTreeId) : undefined
  const drinks = finished ? computeDrinks(input, reviewFor ?? null) : null
  const stats = names ? computeStats(input, results, names) : null
  const photos = Object.fromEntries(Object.entries(galleries).map(([treeId, gallery]) => [treeId, gallery.photos]))
  return (
    <ResultsView
      results={results}
      status={round.status}
      scale={round.scale}
      praise={praise}
      review={review}
      photos={photos}
      thumbs={thumbs}
      drinks={drinks}
      stats={stats}
      treeCardCode={finished ? round.code : undefined}
    />
  )
}
