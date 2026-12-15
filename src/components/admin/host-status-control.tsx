import { StatusControl } from '@/components/admin/status-control'
import { AutoRefresh } from '@/components/auto-refresh'
import { getSupabase } from '@/db/supabase'
import { countUnfinished } from '@/lib/runde/host-hints'
import { listParticipantProgress } from '@/server/participants'
import type { Round } from '@/server/rounds'

/**
 * Start/finish control of the admin pages. While the round runs it counts the unfinished guests
 * for the finish dialog and keeps that number current.
 */
export async function HostStatusControl({
  round,
}: {
  round: Pick<Round, 'id' | 'code' | 'status'>
}) {
  const openGuests =
    round.status === 'active' ? countUnfinished(await listParticipantProgress(getSupabase(), round.id)) : 0
  return (
    <>
      {/* Keeps the number of unfinished guests in the finish dialog current */}
      {round.status === 'active' && <AutoRefresh />}
      <StatusControl
        code={round.code}
        status={round.status}
        openGuests={openGuests}
      />
    </>
  )
}
