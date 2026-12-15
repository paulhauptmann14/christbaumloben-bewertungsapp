import 'server-only'
import { notFound, redirect } from 'next/navigation'
import { cache } from 'react'
import { getSupabase } from '@/db/supabase'
import { requireAdmin } from '@/lib/auth/admin-session'
import { getRoundByCode, type Round } from '@/server/rounds'

/** Once per request – layout and page share the lookup. */
export const getRound = cache((code: string) => getRoundByCode(getSupabase(), code))

/**
 * The round or a 404. With `canonicalPath` (a page, e.g. '/ergebnis'), a code typed in another
 * spelling redirects to the canonical URL.
 */
export async function requireRound(code: string, canonicalPath?: string): Promise<Round> {
  const round = await getRound(code)
  if (!round) notFound()
  if (canonicalPath !== undefined && round.code !== code) redirect(`/runde/${round.code}${canonicalPath}`)
  return round
}

/**
 * Load the round AND check admin access – call this in every admin page and action.
 * The layout alone doesn't protect: Next also renders page segments via RSC requests
 * without running the layout again.
 */
export async function getAdminRound(code: string): Promise<Round> {
  const round = await requireRound(code)
  await requireAdmin(round)
  return round
}
