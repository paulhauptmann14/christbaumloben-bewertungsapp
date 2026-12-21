import { getSupabase } from '@/db/supabase'
import { getAdminRound } from '@/lib/data'
import { resultsWorkbook, workbookFile, workbookFilename } from '@/lib/runde/results-workbook'
import { canSeePraise } from '@/lib/runde/rules'
import { computeStats } from '@/lib/runde/stats'
import { listParticipantNames } from '@/server/participants'
import { listTreePraise, loadResultsWithInput } from '@/server/results-data'

/**
 * "Excel-Datei": ranking in every status; awards, praise and numbers once the round is finished. Checks admin
 * access itself – route handlers don't run the admin layout.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  const round = await getAdminRound(code)
  const sb = getSupabase()
  const atEnd = canSeePraise(round.status)
  const [{ input, results }, praise, names] = await Promise.all([
    loadResultsWithInput(sb, round.id),
    atEnd ? listTreePraise(sb, round.id) : undefined,
    atEnd ? listParticipantNames(sb, round.id) : undefined,
  ])
  const stats = names ? computeStats(input, results, names) : null
  return new Response(await workbookFile(resultsWorkbook({ input, results, praise, stats })), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${workbookFilename(round.name)}"`,
      // Live data of one organizer: never kept by a cache
      'Cache-Control': 'private, no-store',
    },
  })
}
