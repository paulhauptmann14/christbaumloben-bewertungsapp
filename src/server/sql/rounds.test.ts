import type { PGlite } from '@electric-sql/pglite'
import { beforeEach, describe, expect, it } from 'vitest'
import { createSqlDb } from '@/test/sql-db'
import { CLASSIC, addParticipant, addTree, makeRound, rows, scalar } from './helpers'

let db: PGlite
beforeEach(async () => {
  db = await createSqlDb()
})

const claim = (roundId: string, now: string) =>
  scalar<Record<string, unknown> | null>(db, `select claim_pin_attempt($1, $2::timestamptz)`, [roundId, now])
const setRoundStatus = (roundId: string, to: string) =>
  scalar<Record<string, unknown>>(db, `select set_round_status($1, $2::round_status)`, [roundId, to])

describe('create_round', () => {
  it('creates the round with criteria 1..n in order', async () => {
    const round = await makeRound(db)
    expect(round.status).toBe('setup')
    const criteria = await rows<{ name: string; weight: number; position: number }>(
      db,
      `select name, weight, position from rating_criteria where round_id = $1 order by position`,
      [round.id],
    )
    expect(criteria).toEqual(CLASSIC.map((c, i) => ({ ...c, position: i + 1 })))
  })

  it('returns null on a code collision and creates nothing', async () => {
    const first = await makeRound(db)
    const again = await scalar(db, `select to_jsonb(create_round($1, 'Zweite', null, 'h', '[]'::jsonb))`, [first.code])
    expect(again).toBeNull()
    expect(await scalar(db, `select count(*)::int from round`)).toBe(1)
    expect(await scalar(db, `select count(*)::int from rating_criteria`)).toBe(CLASSIC.length)
  })
})

describe('claim_pin_attempt', () => {
  const NOW = '2026-12-15T18:00:00Z'

  it('counts attempts without locking before the 5th', async () => {
    const { id } = await makeRound(db)
    for (let i = 0; i < 4; i++) expect(await claim(id, NOW)).toEqual({ claimed: true, locksUntil: null })
    expect(await scalar(db, `select pin_failed_attempts from round where id = $1`, [id])).toBe(4)
  })

  it('locks on 5th attempt', async () => {
    const { id } = await makeRound(db)
    for (let i = 0; i < 4; i++) await claim(id, NOW)
    const fifth = (await claim(id, NOW)) as { claimed: boolean; locksUntil: string }
    expect(fifth.claimed).toBe(true)
    // lockMinutes(1) = 10
    expect(new Date(fifth.locksUntil).getTime()).toBe(new Date(NOW).getTime() + 10 * 60_000)
    expect(await scalar(db, `select pin_failed_attempts from round where id = $1`, [id])).toBe(0)
    expect(await scalar(db, `select pin_lock_count from round where id = $1`, [id])).toBe(1)

    const sixth = (await claim(id, '2026-12-15T18:05:00Z')) as { claimed: boolean; lockedUntil: string }
    expect(sixth.claimed).toBe(false)
    expect(new Date(sixth.lockedUntil).getTime()).toBe(new Date(fifth.locksUntil).getTime())
  })

  it('doubles the lock each time up to a day', async () => {
    const { id } = await makeRound(db)
    const minutes: number[] = []
    let now = new Date(NOW)
    for (let lock = 1; lock <= 10; lock++) {
      let claimed: { locksUntil: string | null } | null = null
      for (let i = 0; i < 5; i++) claimed = (await claim(id, now.toISOString())) as { locksUntil: string | null }
      const until = new Date(claimed!.locksUntil!)
      minutes.push((until.getTime() - now.getTime()) / 60_000)
      now = new Date(until.getTime() + 1000)
    }
    expect(minutes).toEqual([10, 20, 40, 80, 160, 320, 640, 1280, 1440, 1440])
  })

  it('allows attempts again after the lock expired', async () => {
    const { id } = await makeRound(db)
    for (let i = 0; i < 5; i++) await claim(id, NOW)
    expect(await claim(id, '2026-12-15T18:10:01Z')).toEqual({ claimed: true, locksUntil: null })
  })

  it('returns null for an unknown round', async () => {
    expect(await claim('00000000-0000-0000-0000-000000000000', NOW)).toBeNull()
  })
})

describe('reset_pin_attempts', () => {
  it('clears attempts, lock and lock count', async () => {
    const { id } = await makeRound(db)
    for (let i = 0; i < 5; i++) await claim(id, '2026-12-15T18:00:00Z')
    await db.query(`select reset_pin_attempts($1)`, [id])
    const [row] = await rows(db, `select pin_failed_attempts, pin_locked_until, pin_lock_count from round where id = $1`, [id])
    expect(row).toEqual({ pin_failed_attempts: 0, pin_locked_until: null, pin_lock_count: 0 })
  })
})

describe('set_round_status', () => {
  it('starts without trees (they can be added while the round runs)', async () => {
    const { id } = await makeRound(db)
    expect(await setRoundStatus(id, 'active')).toEqual({ ok: true })
    expect(await scalar(db, `select status from round where id = $1`, [id])).toBe('active')
  })

  it('refuses to start without trees and without criteria', async () => {
    const { id } = await makeRound(db, [])
    expect(await setRoundStatus(id, 'active')).toEqual({
      ok: false,
      reason: 'Leg zuerst mindestens ein Bewertungskriterium an.',
    })
  })

  it('refuses to start without criteria', async () => {
    const { id } = await makeRound(db, [])
    await addTree(db, id, 'A')
    expect(await setRoundStatus(id, 'active')).toEqual({
      ok: false,
      reason: 'Leg zuerst mindestens ein Bewertungskriterium an.',
    })
  })

  it('walks the allowed transitions and refuses the others', async () => {
    const { id } = await makeRound(db)
    await addTree(db, id, 'A')
    expect(await setRoundStatus(id, 'active')).toEqual({ ok: true })
    expect(await setRoundStatus(id, 'finished')).toEqual({ ok: true })
    expect(await setRoundStatus(id, 'setup')).toEqual({ ok: false, reason: 'Dieser Statuswechsel ist nicht möglich.' })
    expect(await setRoundStatus(id, 'active')).toEqual({ ok: true })
    expect(await setRoundStatus(id, 'setup')).toEqual({ ok: true })
    expect(await setRoundStatus(id, 'finished')).toEqual({ ok: false, reason: 'Dieser Statuswechsel ist nicht möglich.' })
    expect(await scalar(db, `select status from round where id = $1`, [id])).toBe('setup')
  })

  it('reports an unknown round', async () => {
    expect(await setRoundStatus('00000000-0000-0000-0000-000000000000', 'active')).toEqual({
      ok: false,
      reason: 'Runde nicht gefunden.',
    })
  })
})

describe('purge_expired', () => {
  const NOW = '2026-12-15T12:00:00Z'

  it('purge_expired returns the photo paths (all of each tree) of rounds older than 90 days', async () => {
    const old = await makeRound(db)
    const fresh = await makeRound(db)
    const photo = (roundId: string, treeId: string, path: string) =>
      db.query(`insert into tree_photo (round_id, tree_id, path) values ($1, $2, $3)`, [roundId, treeId, path])
    const a = await addTree(db, old.id, 'Alt 1')
    await addTree(db, old.id, 'Alt 2')
    const c = await addTree(db, old.id, 'Alt 3')
    const n = await addTree(db, fresh.id, 'Neu')
    await photo(old.id, a.id, `${old.id}/a/x.jpg`)
    await photo(old.id, c.id, `${old.id}/c/y.jpg`)
    await photo(old.id, c.id, `${old.id}/c/w.jpg`)
    await photo(fresh.id, n.id, `${fresh.id}/n/z.jpg`)
    await db.query(`update round set created_at = $2::timestamptz - interval '91 days' where id = $1`, [old.id, NOW])
    await db.query(`update round set created_at = $2::timestamptz - interval '89 days' where id = $1`, [fresh.id, NOW])

    const result = await scalar<{ rounds: number; sessions: number; photoPaths: string[] }>(
      db,
      `select purge_expired($1::timestamptz)`,
      [NOW],
    )
    expect(result.rounds).toBe(1)
    expect(result.sessions).toBe(0)
    expect([...result.photoPaths].sort()).toEqual([`${old.id}/a/x.jpg`, `${old.id}/c/w.jpg`, `${old.id}/c/y.jpg`])
    expect(await scalar(db, `select count(*)::int from round`)).toBe(1)
    expect(await scalar(db, `select count(*)::int from tree`)).toBe(1)
  })

  it('deletes expired sessions only and returns an empty path list when there is nothing', async () => {
    const round = await makeRound(db)
    const p = await addParticipant(db, round.id)
    await db.query(
      `insert into session (participant_id, token_hash, expires_at) values ($1, 'a', $2::timestamptz - interval '1 second'), ($1, 'b', $2::timestamptz + interval '1 day')`,
      [p, NOW],
    )
    const result = await scalar<{ rounds: number; sessions: number; photoPaths: string[] }>(
      db,
      `select purge_expired($1::timestamptz)`,
      [NOW],
    )
    expect(result).toEqual({ rounds: 0, sessions: 1, photoPaths: [] })
    expect(await scalar(db, `select token_hash from session`)).toBe('b')
  })

  it('treats a round exactly 90 days old as expired', async () => {
    const round = await makeRound(db)
    await db.query(`update round set created_at = $2::timestamptz - interval '90 days' where id = $1`, [round.id, NOW])
    const result = await scalar<{ rounds: number }>(db, `select purge_expired($1::timestamptz)`, [NOW])
    expect(result.rounds).toBe(1)
  })
})
