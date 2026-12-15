import { getSupabase } from '@/db/supabase'
import { isAuthorizedCron } from '@/lib/auth/cron'
import { purgeExpired } from '@/server/rounds'

/**
 * Daily cleanup (vercel.json → crons): deletes rounds past the retention period (and their photos in Storage) and expired sessions.
 * Vercel sends `Authorization: Bearer <CRON_SECRET>`; without a configured secret the route stays closed.
 */
export async function GET(request: Request) {
  if (!isAuthorizedCron(request.headers.get('authorization'), process.env.CRON_SECRET)) {
    return new Response('Unauthorized', { status: 401 })
  }
  const { rounds, sessions, photoPaths } = await purgeExpired(getSupabase())
  const deleted = { rounds, sessions }
  // Counts only – no codes or names in the logs
  console.info(`purge: ${deleted.rounds} rounds, ${deleted.sessions} sessions, ${photoPaths.length} photos deleted`)
  return Response.json({ deleted })
}
