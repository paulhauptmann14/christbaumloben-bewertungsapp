import { beforeEach, describe, expect, it, vi } from 'vitest'
import { asc, eq } from 'drizzle-orm'
import { verifyPin } from '@/lib/auth/pin'
import { createTestDb } from '@/test/db'
import { locksRoundRow } from '@/test/locks'
import type { Db } from '@/db/types'
import { participants, ratingCriteria, sessions, rounds, trees } from '@/db/schema'
import { PRESETS } from '@/lib/runde/presets'
import { joinRound } from './participants'
import {
  MAX_PIN_ATTEMPTS,
  claimPinAttempt,
  createRound,
  deleteRound,
  getRoundByCode,
  purgeExpired,
  setRoundStatus,
  updateRoundDetails,
  verifyAdminPin,
} from './rounds'

// The real check, wrapped so tests can count how many PINs were actually checked
vi.mock('@/lib/auth/pin', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/pin')>()
  return { ...actual, verifyPin: vi.fn(actual.verifyPin) }
})

let db: Db
beforeEach(async () => {
  db = await createTestDb()
  vi.mocked(verifyPin).mockClear()
})
const input = { name: 'Christbaumloben', preset: 'schnaps' as const, pin: '1234' }

describe('createRound', () => {
  it('stores the round with a hashed pin and the preset criteria', async () => {
    const t = await createRound(db, input)
    expect(t.code).toMatch(/^[2-9A-HJ-NP-Z]{6}$/)
    expect(t.status).toBe('setup')
    expect(t.adminPinHash).not.toContain('1234')
    const criteria = await db
      .select()
      .from(ratingCriteria)
      .where(eq(ratingCriteria.roundId, t.id))
      .orderBy(asc(ratingCriteria.position))
    expect(t.scale).toBe('five')
    expect(criteria.map((c) => [c.name, c.position, c.weight, c.scaleMin, c.scaleMax])).toEqual(
      PRESETS.schnaps.criteria.map((c, i) => [c.name, i + 1, c.weight, 1, 5]),
    )
  })
})

describe('getRoundByCode', () => {
  it('finds rounds case-insensitively', async () => {
    const t = await createRound(db, input)
    expect((await getRoundByCode(db, t.code.toLowerCase()))?.id).toBe(t.id)
  })
  it('returns null for invalid or unknown codes', async () => {
    expect(await getRoundByCode(db, 'nope')).toBeNull()
    expect(await getRoundByCode(db, '222222')).toBeNull()
  })
})

describe('verifyAdminPin', () => {
  const now = new Date('2026-10-01T20:00:00Z')
  const minutesLater = (m: number) => new Date(now.getTime() + m * 60_000)

  it('accepts the correct pin', async () => {
    const t = await createRound(db, input)
    expect(await verifyAdminPin(db, t.code, '1234', now)).toMatchObject({ ok: true, round: { id: t.id } })
  })

  it('returns not_found for unknown codes', async () => {
    expect(await verifyAdminPin(db, '222222', '1234', now)).toEqual({ ok: false, reason: 'not_found' })
  })

  it('locks for 10 minutes after 5 wrong attempts', async () => {
    const t = await createRound(db, input)
    for (let i = 1; i < MAX_PIN_ATTEMPTS; i++) {
      expect(await verifyAdminPin(db, t.code, '0000', now)).toEqual({ ok: false, reason: 'wrong_pin' })
    }
    expect(await verifyAdminPin(db, t.code, '0000', now)).toMatchObject({ ok: false, reason: 'locked' })
    expect(await verifyAdminPin(db, t.code, '1234', minutesLater(5))).toMatchObject({ ok: false, reason: 'locked' })
    expect(await verifyAdminPin(db, t.code, '1234', minutesLater(11))).toMatchObject({ ok: true })
    const [row] = await db.select().from(rounds).where(eq(rounds.id, t.id))
    expect(row.pinFailedAttempts).toBe(0)
    expect(row.pinLockedUntil).toBeNull()
  })

  it('makes every further lockout twice as long until a successful login', async () => {
    const t = await createRound(db, input)
    const failUntilLocked = async (at: Date) => {
      for (let i = 0; i < MAX_PIN_ATTEMPTS; i++) await verifyAdminPin(db, t.code, '0000', at)
    }
    await failUntilLocked(now) // 1st lock: 10 minutes
    await failUntilLocked(minutesLater(11)) // 2nd lock: 20 minutes
    expect(await verifyAdminPin(db, t.code, '1234', minutesLater(30))).toMatchObject({ ok: false, reason: 'locked' })
    expect(await verifyAdminPin(db, t.code, '1234', minutesLater(32))).toMatchObject({ ok: true })

    const [row] = await db.select().from(rounds).where(eq(rounds.id, t.id))
    expect(row.pinLockCount).toBe(0)
    await failUntilLocked(minutesLater(40)) // after a success it starts at 10 minutes again
    expect(await verifyAdminPin(db, t.code, '1234', minutesLater(51))).toMatchObject({ ok: true })
  })

  it('counts parallel wrong attempts atomically so the lockout cannot be bypassed', async () => {
    const t = await createRound(db, input)
    const results = await Promise.all(
      Array.from({ length: 10 }, () => verifyAdminPin(db, t.code, '0000', now)),
    )
    const wrong = results.filter((r) => !r.ok && r.reason === 'wrong_pin').length
    expect(wrong).toBeLessThan(MAX_PIN_ATTEMPTS)
    expect(await verifyAdminPin(db, t.code, '1234', minutesLater(1))).toMatchObject({ ok: false, reason: 'locked' })
  })

  it('checks at most MAX_PIN_ATTEMPTS pins per lock window, however many requests run in parallel', async () => {
    const t = await createRound(db, input)
    const results = await Promise.all(
      Array.from({ length: 40 }, () => verifyAdminPin(db, t.code, '0000', now)),
    )
    expect(vi.mocked(verifyPin)).toHaveBeenCalledTimes(MAX_PIN_ATTEMPTS)
    expect(results.filter((r) => !r.ok && r.reason === 'wrong_pin')).toHaveLength(MAX_PIN_ATTEMPTS - 1)
    // One burst is one lockout (10 minutes), not dozens that jump straight to a day
    const [row] = await db.select().from(rounds).where(eq(rounds.id, t.id))
    expect(row.pinLockCount).toBe(1)
    expect(row.pinLockedUntil).toEqual(minutesLater(10))
    expect(await verifyAdminPin(db, t.code, '1234', minutesLater(11))).toMatchObject({ ok: true })
  })

  it('lets the correct pin through as the last attempt and lifts the lock it set', async () => {
    const t = await createRound(db, input)
    for (let i = 1; i < MAX_PIN_ATTEMPTS; i++) await verifyAdminPin(db, t.code, '0000', now)
    expect(await verifyAdminPin(db, t.code, '1234', now)).toMatchObject({ ok: true })
    const [row] = await db.select().from(rounds).where(eq(rounds.id, t.id))
    expect(row).toMatchObject({ pinFailedAttempts: 0, pinLockedUntil: null, pinLockCount: 0 })
  })

  it('reads the counter under a row lock, so parallel requests on real Postgres queue up', async () => {
    // PGlite runs transactions one after another, so the parallel tests above pass even without the
    // lock (real Postgres was checked separately). This proves the lock itself; the locked-out path
    // only reads, so the row keeps the lock holder in xmax.
    const t = await createRound(db, input)
    await db.update(rounds).set({ pinLockedUntil: minutesLater(10) }).where(eq(rounds.id, t.id))
    expect(await locksRoundRow(db, t.id, (tx) => claimPinAttempt(tx, t.id, now))).toBe(true)
  })
})

describe('setRoundStatus', () => {
  it('requires a tree before starting', async () => {
    const t = await createRound(db, input)
    expect(await setRoundStatus(db, t.id, 'active')).toEqual({
      ok: false, reason: 'Füg zuerst mindestens einen Baum hinzu.',
    })
  })

  it('moves through setup → active → finished → active', async () => {
    const t = await createRound(db, input)
    await db.insert(trees).values({ roundId: t.id, position: 1, name: 'Riesling' })
    expect(await setRoundStatus(db, t.id, 'active')).toEqual({ ok: true })
    expect(await setRoundStatus(db, t.id, 'finished')).toEqual({ ok: true })
    expect(await setRoundStatus(db, t.id, 'active')).toEqual({ ok: true })
    expect((await getRoundByCode(db, t.code))?.status).toBe('active')
  })
})

describe('updateRoundDetails', () => {
  it('changes only its own fields', async () => {
    const t = await createRound(db, input)
    expect(t.description).toBeNull()
    await updateRoundDetails(db, t.id, { name: 'Neu', description: 'Mosel-Abend' })
    expect(await getRoundByCode(db, t.code)).toMatchObject({
      name: 'Neu',
      description: 'Mosel-Abend',
      status: t.status,
    })
    await updateRoundDetails(db, t.id, { name: 'Neu', description: null })
    expect((await getRoundByCode(db, t.code))?.description).toBeNull()
  })

  it('stores the description given when creating', async () => {
    const t = await createRound(db, { ...input, description: 'Bitte Brot mitbringen.' })
    expect((await getRoundByCode(db, t.code))?.description).toBe('Bitte Brot mitbringen.')
  })
})

describe('deleteRound', () => {
  it('removes the round with everything that belongs to it', async () => {
    const t = await createRound(db, input)
    const other = await createRound(db, input)
    await db.insert(trees).values({ roundId: t.id, position: 1, name: 'Riesling' })
    await db.insert(participants).values({ roundId: t.id, name: 'Anna' })
    await deleteRound(db, t.id)
    expect(await getRoundByCode(db, t.code)).toBeNull()
    expect(await db.select().from(trees)).toEqual([])
    expect(await db.select().from(participants)).toEqual([])
    expect(await db.select().from(ratingCriteria).where(eq(ratingCriteria.roundId, t.id))).toEqual([])
    expect(await getRoundByCode(db, other.code)).not.toBeNull()
  })
})

describe('retention', () => {
  const DAY = 86_400_000
  const backdate = (id: string, days: number) =>
    db.update(rounds).set({ createdAt: new Date(Date.now() - days * DAY) }).where(eq(rounds.id, id))

  it('deletes rounds older than 90 days with everything in them', async () => {
    const old = await createRound(db, input)
    const fresh = await createRound(db, input)
    await db.insert(trees).values({ roundId: old.id, position: 1, name: 'Alt' })
    await joinRound(db, old.id, 'Anna')
    await backdate(old.id, 91)
    await backdate(fresh.id, 89)

    expect(await purgeExpired(db)).toEqual({ rounds: 1, sessions: 0 })

    expect((await db.select().from(rounds)).map((t) => t.id)).toEqual([fresh.id])
    expect(await db.select().from(trees)).toEqual([])
    expect(await db.select().from(participants)).toEqual([])
  })

  it('removes expired guest sessions', async () => {
    const t = await createRound(db, input)
    await joinRound(db, t.id, 'Anna', new Date(Date.now() - 31 * DAY))
    await joinRound(db, t.id, 'Ben')
    expect(await purgeExpired(db)).toEqual({ rounds: 0, sessions: 1 })
    expect(await db.select().from(sessions)).toHaveLength(1)
  })

  it('treats an expired round as gone when looked up by code', async () => {
    const t = await createRound(db, input)
    await backdate(t.id, 91)
    expect(await getRoundByCode(db, t.code)).toBeNull()
    expect(await db.select().from(rounds)).toEqual([])
  })
})
