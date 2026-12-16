import { ResultsView } from '@/components/results-view'
import { getSupabase } from '@/db/supabase'
import { computeDrinks } from '@/lib/runde/drinks'
import { computeReview } from '@/lib/runde/review'
import { canSeePraise, canSeeResults } from '@/lib/runde/rules'
import { signedPhotoUrlsByTree } from '@/server/photos'
import { listTreePraise, loadResultsWithInput } from '@/server/results-data'
import type { Round } from '@/server/rounds'

/**
 * `reviewFor`: undefined = no review (admin area), null = group part only (not a guest),
 * participant ID = personal review. Only computed once the round is finished.
 */
export async function ResultsSection({
  round,
  isAdmin,
  reviewFor,
}: {
  round: Round
  isAdmin: boolean
  reviewFor?: string | null
}) {
  if (!canSeeResults(round.status, isAdmin)) {
    return <p className="mt-10 text-muted-foreground">Die Ergebnisse erscheinen, sobald die Runde läuft.</p>
  }
  const [{ input, results }, praise] = await Promise.all([
    loadResultsWithInput(getSupabase(), round.id),
    // Praise aren't loaded at all before the end
    canSeePraise(round.status) ? listTreePraise(getSupabase(), round.id) : undefined,
  ])
  const review = round.status === 'finished' && reviewFor !== undefined ? computeReview(input, results, reviewFor) : undefined
  const drinks = round.status === 'finished' ? computeDrinks(input, reviewFor ?? null) : null
  const photos = await signedPhotoUrlsByTree(getSupabase(), input.trees)
  return <ResultsView results={results} status={round.status} scale={round.scale} praise={praise} review={review} photos={photos} drinks={drinks} />
}
