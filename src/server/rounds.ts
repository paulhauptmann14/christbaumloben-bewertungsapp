import { eq, lt, lte } from 'drizzle-orm'
import type { Db } from '@/db/types'
import { ratingCriteria, sessions, rounds } from '@/db/schema'
import { generateCode, normalizeCode } from '@/lib/runde/code'
import { PRESETS, type PresetKey } from '@/lib/runde/presets'
import { hashPin, verifyPin } from '@/lib/auth/pin'
import { lockMinutes } from '@/lib/auth/pin-lockout'
import { isExpired, retentionCutoff } from '@/lib/runde/retention'
import { canTransition, type RoundStatus } from '@/lib/runde/rules'
import { countCriteria, presetCriteriaRows } from './criteria'
import { countTrees } from './trees'

export type Round = typeof rounds.$inferSelect

export const MAX_PIN_ATTEMPTS = 5
const CODE_ATTEMPTS = 5

export async function createRound(
  db: Db,
  input: { name: string; description?: string | null; preset: PresetKey; pin: string },
): Promise<Round> {
  const adminPinHash = await hashPin(input.pin)
  await purgeExpired(db)
  return db.transaction(async (tx) => {
    for (let attempt = 0; attempt < CODE_ATTEMPTS; attempt++) {
      const [round] = await tx
        .insert(rounds)
        .values({
          code: generateCode(),
          name: input.name,
          description: input.description ?? null,
          scale: PRESETS[input.preset].scale,
          adminPinHash,
        })
        .onConflictDoNothing({ target: rounds.code })
        .returning()
      if (!round) continue
      await tx.insert(ratingCriteria).values(presetCriteriaRows(round.id, input.preset))
      return round
    }
    throw new Error('Could not generate a unique round code')
  })
}

export async function getRoundByCode(db: Db, code: string): Promise<Round | null> {
  const normalized = normalizeCode(code)
  if (!normalized) return null
  const [round] = await db.select().from(rounds).where(eq(rounds.code, normalized))
  if (!round) return null
  // Past the retention period it's gone – even if no cleanup has run yet
  if (isExpired(round.createdAt)) {
    await db.delete(rounds).where(eq(rounds.id, round.id))
    return null
  }
  return round
}

/**
 * Deletes rounds past the retention period (trees, guests, sessions, ratings follow via cascade)
 * and expired guest sessions. Runs daily via the cron route (/api/cron/purge) and, as a fallback
 * without a scheduler (e.g. Docker), whenever a round is created.
 */
export async function purgeExpired(db: Db, now: Date = new Date()): Promise<{ rounds: number; sessions: number }> {
  const deletedRounds = await db
    .delete(rounds)
    .where(lte(rounds.createdAt, retentionCutoff(now)))
    .returning({ id: rounds.id })
  const deletedSessions = await db
    .delete(sessions)
    .where(lt(sessions.expiresAt, now))
    .returning({ id: sessions.id })
  return { rounds: deletedRounds.length, sessions: deletedSessions.length }
}

type AdminLoginResult =
  | { ok: true; round: Round }
  | { ok: false; reason: 'not_found' | 'wrong_pin' }
  | { ok: false; reason: 'locked'; lockedUntil: Date }

type PinClaim =
  | { claimed: false; lockedUntil: Date }
  | { claimed: true; locksUntil: Date | null }

/**
 * Takes one of the MAX_PIN_ATTEMPTS checks of the current lock window. The row lock queues parallel
 * requests, so at most MAX_PIN_ATTEMPTS PINs are ever checked per window. The attempt that takes the
 * last check sets the lock right away – before its PIN is checked; a correct PIN lifts it again.
 * FOR NO KEY UPDATE: guests joining or rating (FK checks) are not blocked.
 */
export async function claimPinAttempt(db: Db, roundId: string, now: Date): Promise<PinClaim | null> {
  return db.transaction(async (tx) => {
    const byId = eq(rounds.id, roundId)
    const [row] = await tx
      .select({
        attempts: rounds.pinFailedAttempts,
        lockedUntil: rounds.pinLockedUntil,
        lockCount: rounds.pinLockCount,
      })
      .from(rounds)
      .where(byId)
      .for('no key update')
    if (!row) return null
    if (row.lockedUntil && row.lockedUntil > now) return { claimed: false, lockedUntil: row.lockedUntil }

    const attempts = row.attempts + 1
    if (attempts < MAX_PIN_ATTEMPTS) {
      await tx.update(rounds).set({ pinFailedAttempts: attempts }).where(byId)
      return { claimed: true, locksUntil: null }
    }
    const lockCount = row.lockCount + 1
    const locksUntil = new Date(now.getTime() + lockMinutes(lockCount) * 60_000)
    await tx
      .update(rounds)
      .set({ pinFailedAttempts: 0, pinLockCount: lockCount, pinLockedUntil: locksUntil })
      .where(byId)
    return { claimed: true, locksUntil }
  })
}

export async function verifyAdminPin(
  db: Db,
  code: string,
  pin: string,
  now: Date = new Date(),
): Promise<AdminLoginResult> {
  const round = await getRoundByCode(db, code)
  if (!round) return { ok: false, reason: 'not_found' }

  // Count (and lock) before checking: the slow hash check runs outside the row lock
  const claim = await claimPinAttempt(db, round.id, now)
  if (!claim) return { ok: false, reason: 'not_found' }
  if (!claim.claimed) return { ok: false, reason: 'locked', lockedUntil: claim.lockedUntil }

  if (await verifyPin(pin, round.adminPinHash)) {
    await db
      .update(rounds)
      .set({ pinFailedAttempts: 0, pinLockedUntil: null, pinLockCount: 0 })
      .where(eq(rounds.id, round.id))
    return { ok: true, round }
  }
  if (claim.locksUntil) return { ok: false, reason: 'locked', lockedUntil: claim.locksUntil }
  return { ok: false, reason: 'wrong_pin' }
}

/** Name and description – always editable, they reveal nothing about the trees. */
export async function updateRoundDetails(
  db: Db,
  roundId: string,
  details: { name: string; description: string | null },
): Promise<void> {
  await db
    .update(rounds)
    .set({ name: details.name, description: details.description })
    .where(eq(rounds.id, roundId))
}

export async function setRoundStatus(
  db: Db,
  roundId: string,
  to: RoundStatus,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  return db.transaction(async (tx) => {
    const [round] = await tx.select().from(rounds).where(eq(rounds.id, roundId)).for('update')
    if (!round) return { ok: false, reason: 'Runde nicht gefunden.' } as const
    const check = canTransition(round.status, to, {
      treeCount: await countTrees(tx, roundId),
      criteriaCount: await countCriteria(tx, roundId),
    })
    if (!check.ok) return check
    await tx.update(rounds).set({ status: to }).where(eq(rounds.id, roundId))
    return { ok: true } as const
  })
}

/** Deletes the round; trees, guests, sessions, criteria and ratings go away via cascade. */
export async function deleteRound(db: Db, roundId: string): Promise<void> {
  await db.delete(rounds).where(eq(rounds.id, roundId))
}
