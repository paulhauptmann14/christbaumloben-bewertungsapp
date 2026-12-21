import type { Sb } from '@/db/supabase'
import type { Round } from './rounds'
import { loadResultsWithInput } from './results-data'

type Loaded = Awaited<ReturnType<typeof loadResultsWithInput>>

/** Shorter than the 5-s refresh, so nobody sees an old state for more than one refresh */
export const LIVE_RESULTS_MS = 2000

// On globalThis, like the Supabase client: pages and actions are separate bundles in one process
const store = globalThis as typeof globalThis & { __liveResults?: Map<string, { at: number; loaded: Promise<Loaded> }> }
const cache = (store.__liveResults ??= new Map())

/**
 * Results for the pages that refresh every 5 seconds. While the round runs, everybody looking at the same moment
 * shares one load (all ratings of the round: 750 KB with 30 trees and 40 guests). A finished round is always
 * loaded fresh: the podium must be right at once.
 */
export function loadRoundResults(sb: Sb, round: Pick<Round, 'id' | 'code' | 'status'>, now: () => number = Date.now): Promise<Loaded> {
  if (round.status !== 'active') return loadResultsWithInput(sb, round.id)
  const t = now()
  for (const [code, entry] of cache) if (t - entry.at >= LIVE_RESULTS_MS) cache.delete(code)
  const known = cache.get(round.code)
  if (known) return known.loaded
  const loaded = loadResultsWithInput(sb, round.id)
  const entry = { at: t, loaded }
  cache.set(round.code, entry)
  loaded.catch(() => {
    if (cache.get(round.code) === entry) cache.delete(round.code)
  })
  return loaded
}

/** After every change to a round, so whoever made it sees it at once. */
export function forgetLiveResults(code: string) {
  cache.delete(code)
}
