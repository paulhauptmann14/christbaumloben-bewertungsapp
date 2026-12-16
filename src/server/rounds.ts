import type { Sb } from '@/db/supabase'
import type { Database } from '@/db/database.types'
import { generateCode, normalizeCode } from '@/lib/runde/code'
import type { PresetKey, Scale } from '@/lib/runde/presets'
import { hashPin, verifyPin } from '@/lib/auth/pin'
import { isExpired } from '@/lib/runde/retention'
import type { RoundStatus } from '@/lib/runde/rules'
import { presetCriteriaJson } from './criteria'
import { check, raise, unwrap } from './errors'
import { removeOrphanedRoundPhotos, removePhotos, removeRoundPhotos } from './photos'

type RoundRow = Database['public']['Tables']['round']['Row']

export type Round = {
  id: string
  code: string
  name: string
  description: string | null
  /** Storage path of the optional round logo (`<roundId>/logo/<uuid>.png`) */
  logoPath: string | null
  status: RoundStatus
  /** Guests see the ranking while the round runs (off: only after it ends); the organizer always does */
  liveResults: boolean
  /** Stars are fixed 1–5 since the Christbaumloben; the column is gone, the value stays for the callers */
  scale: Scale
  adminPinHash: string
  pinFailedAttempts: number
  pinLockedUntil: Date | null
  pinLockCount: number
  createdAt: Date
}

export const toRound = (row: RoundRow): Round => ({
  id: row.id,
  code: row.code,
  name: row.name,
  description: row.description,
  logoPath: row.logo_path,
  status: row.status,
  liveResults: row.live_results,
  scale: 'five',
  adminPinHash: row.admin_pin_hash,
  pinFailedAttempts: row.pin_failed_attempts,
  pinLockedUntil: row.pin_locked_until ? new Date(row.pin_locked_until) : null,
  pinLockCount: row.pin_lock_count,
  createdAt: new Date(row.created_at),
})

export const MAX_PIN_ATTEMPTS = 5
const CODE_ATTEMPTS = 5

export async function createRound(
  sb: Sb,
  input: { name: string; description?: string | null; preset: PresetKey; pin: string },
): Promise<Round> {
  const adminPinHash = await hashPin(input.pin)
  await purgeExpired(sb)
  for (let attempt = 0; attempt < CODE_ATTEMPTS; attempt++) {
    const row = unwrap(
      await sb.rpc('create_round', {
        p_code: generateCode(),
        p_name: input.name,
        // The generated type has no null; the function takes it (description is optional)
        p_description: (input.description ?? null) as string,
        p_pin_hash: adminPinHash,
        p_criteria: presetCriteriaJson(input.preset),
      }),
    )
    // A code collision arrives as null or as an object with only null columns
    if (row?.id) return toRound(row)
  }
  throw new Error('Could not generate a unique round code')
}

export async function getRoundByCode(sb: Sb, code: string): Promise<Round | null> {
  const normalized = normalizeCode(code)
  if (!normalized) return null
  const row = unwrap(await sb.from('round').select('*').eq('code', normalized).maybeSingle())
  if (!row) return null
  const round = toRound(row)
  // Past the retention period it's gone – even if no cleanup has run yet
  if (isExpired(round.createdAt)) {
    await deleteRound(sb, round.id)
    return null
  }
  return round
}

/**
 * Deletes rounds past the retention period (trees, guests, sessions, ratings follow via cascade)
 * and expired guest sessions. Runs daily via the cron route (/api/cron/purge) and, as a fallback
 * without a scheduler, whenever a round is created. The photos are removed from Storage here as well:
 * the known `photoPaths`, then every object of rounds that no longer exist (uploads that were never
 * confirmed have no row). A failure is logged, the rows are gone by then either way.
 */
export async function purgeExpired(
  sb: Sb,
  now: Date = new Date(),
): Promise<{ rounds: number; sessions: number; photoPaths: string[] }> {
  const { data, error } = await sb.rpc('purge_expired', { p_now: now.toISOString() })
  if (error) raise(error)
  const result = data as { rounds: number; sessions: number; photoPaths: string[] }
  try {
    await removePhotos(sb, result.photoPaths)
  } catch {
    // Counts only – no paths in the logs
    console.error(`purge: could not remove ${result.photoPaths.length} photo(s) from Storage`)
  }
  try {
    await removeOrphanedRoundPhotos(sb)
  } catch {
    console.error('purge: could not sweep orphaned photos from Storage')
  }
  return { rounds: result.rounds, sessions: result.sessions, photoPaths: result.photoPaths }
}

type AdminLoginResult =
  | { ok: true; round: Round }
  | { ok: false; reason: 'not_found' | 'wrong_pin' }
  | { ok: false; reason: 'locked'; lockedUntil: Date }

type PinClaim =
  | { claimed: false; lockedUntil: Date }
  | { claimed: true; locksUntil: Date | null }

/**
 * Takes one of the MAX_PIN_ATTEMPTS checks of the current lock window (claim_pin_attempt: row lock, so at
 * most MAX_PIN_ATTEMPTS PINs are ever checked per window). The attempt that takes the last check sets the
 * lock right away – before its PIN is checked; a correct PIN lifts it again (reset_pin_attempts).
 */
export async function claimPinAttempt(sb: Sb, roundId: string, now: Date): Promise<PinClaim | null> {
  const { data, error } = await sb.rpc('claim_pin_attempt', { p_round_id: roundId, p_now: now.toISOString() })
  if (error) raise(error)
  if (data === null) return null
  const claim = data as { claimed: boolean; lockedUntil?: string; locksUntil?: string | null }
  if (!claim.claimed) return { claimed: false, lockedUntil: new Date(claim.lockedUntil!) }
  return { claimed: true, locksUntil: claim.locksUntil ? new Date(claim.locksUntil) : null }
}

export async function verifyAdminPin(
  sb: Sb,
  code: string,
  pin: string,
  now: Date = new Date(),
): Promise<AdminLoginResult> {
  const round = await getRoundByCode(sb, code)
  if (!round) return { ok: false, reason: 'not_found' }

  // Count (and lock) before checking: the slow hash check runs outside the row lock
  const claim = await claimPinAttempt(sb, round.id, now)
  if (!claim) return { ok: false, reason: 'not_found' }
  if (!claim.claimed) return { ok: false, reason: 'locked', lockedUntil: claim.lockedUntil }

  if (await verifyPin(pin, round.adminPinHash)) {
    check(await sb.rpc('reset_pin_attempts', { p_round_id: round.id }))
    return { ok: true, round }
  }
  if (claim.locksUntil) return { ok: false, reason: 'locked', lockedUntil: claim.locksUntil }
  return { ok: false, reason: 'wrong_pin' }
}

/** Name and description – always editable, they reveal nothing about the trees. */
export async function updateRoundDetails(
  sb: Sb,
  roundId: string,
  details: { name: string; description: string | null },
): Promise<void> {
  check(await sb.from('round').update({ name: details.name, description: details.description }).eq('id', roundId))
}

export async function setLiveResults(sb: Sb, roundId: string, enabled: boolean): Promise<void> {
  check(await sb.from('round').update({ live_results: enabled }).eq('id', roundId))
}

export async function setRoundStatus(
  sb: Sb,
  roundId: string,
  to: RoundStatus,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const { data, error } = await sb.rpc('set_round_status', { p_round_id: roundId, p_to: to })
  if (error) raise(error)
  const result = data as { ok: true } | { ok: false; reason: string }
  return result.ok ? { ok: true } : { ok: false, reason: result.reason }
}

/**
 * Deletes the round; trees, guests, sessions, criteria and ratings go away via cascade. Afterwards every
 * object below `<roundId>/` is removed from Storage, including uploads that were never confirmed.
 * A Storage failure is only logged (the orphan sweep in `purgeExpired` cleans up later).
 */
export async function deleteRound(sb: Sb, roundId: string): Promise<void> {
  check(await sb.from('round').delete().eq('id', roundId))
  // The row is gone either way: a Storage outage must not turn the delete (or the 404 of an expired round)
  // into a 500. What stays behind is removed by the orphan sweep in purgeExpired. Error type only, no ids.
  try {
    await removeRoundPhotos(sb, roundId)
  } catch (error) {
    console.error('deleteRound: removing photos failed', error instanceof Error ? error.name : typeof error)
  }
}

