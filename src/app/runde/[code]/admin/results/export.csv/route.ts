import { getSupabase } from '@/db/supabase'
import { getAdminRound } from '@/lib/data'
import { computeDrinks } from '@/lib/runde/drinks'
import { resultsCsv, resultsCsvFilename } from '@/lib/runde/results-csv'
import { loadResultsWithInput } from '@/server/results-data'

/**
 * "Als Tabelle herunterladen": the results as CSV for the organizer, in every status (live figures while the
 * round runs). Checks admin access itself – route handlers don't run the admin layout. No guest names.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  const round = await getAdminRound(code)
  const { input, results } = await loadResultsWithInput(getSupabase(), round.id)
  return new Response(resultsCsv(results, computeDrinks(input, null)), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${resultsCsvFilename(round.name)}"`,
      // Live data of one organizer: never kept by a cache
      'Cache-Control': 'private, no-store',
    },
  })
}
