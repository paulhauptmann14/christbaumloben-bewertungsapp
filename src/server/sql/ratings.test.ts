import type { PGlite } from '@electric-sql/pglite'
import { beforeEach, describe, expect, it } from 'vitest'
import { createSqlDb } from '@/test/sql-db'
import { addParticipant, addTree, criteriaIds, makeRound, rows, scalar, setStatus } from './helpers'

let db: PGlite
beforeEach(async () => {
  db = await createSqlDb()
})

type Save = { treeId: string; shownPosition: number; praise?: string | null; values?: Record<string, number> }

/** Round with 2 trees (A=1, B=2), one guest and the criterion ids; status active. */
async function setup() {
  const round = await makeRound(db)
  const a = await addTree(db, round.id, 'A')
  const b = await addTree(db, round.id, 'B')
  const participant = await addParticipant(db, round.id)
  const criteria = await criteriaIds(db, round.id)
  await setStatus(db, round.id, 'active')
  const all = Object.fromEntries(criteria.map((c) => [c, 4]))
  const save = (s: Save, who = participant, roundId = round.id) =>
    scalar<Record<string, unknown>>(db, `select save_rating($1, $2, $3, $4, $5, $6::jsonb)`, [
      roundId,
      who,
      s.treeId,
      s.shownPosition,
      s.praise ?? null,
      JSON.stringify(s.values ?? all),
    ])
  return { round, a, b, participant, criteria, all, save }
}

const count = (table: string) => scalar<number>(db, `select count(*)::int from ${table}`)

describe('save_rating', () => {
  it('stores rating and values and returns position and total', async () => {
    const { a, b, save, criteria } = await setup()
    expect(await save({ treeId: b.id, shownPosition: 2, praise: 'Wunderbar' })).toEqual({ ok: true, position: 2, total: 2 })
    expect(await scalar(db, `select praise from rating where tree_id = $1`, [b.id])).toBe('Wunderbar')
    expect(await count('rating_value')).toBe(criteria.length)
    expect(await save({ treeId: a.id, shownPosition: 1 })).toEqual({ ok: true, position: 1, total: 2 })
  })

  it('save_rating rejects moved position', async () => {
    const { round, a, save } = await setup()
    await scalar(db, `select move_tree($1, $2, 'down')`, [round.id, a.id])
    expect(await save({ treeId: a.id, shownPosition: 1 })).toEqual({ ok: false, reason: 'moved' })
    expect(await count('rating')).toBe(0)
    // with the new number it goes through
    expect(await save({ treeId: a.id, shownPosition: 2 })).toEqual({ ok: true, position: 2, total: 2 })
  })

  it('save_rating rejects finished round', async () => {
    const { round, a, save } = await setup()
    await setStatus(db, round.id, 'finished')
    expect(await save({ treeId: a.id, shownPosition: 1 })).toEqual({ ok: false, reason: 'finished' })
    expect(await count('rating')).toBe(0)
  })

  it('rejects a round that has not started (paused)', async () => {
    const { round, a, save } = await setup()
    await setStatus(db, round.id, 'setup')
    expect(await save({ treeId: a.id, shownPosition: 1 })).toEqual({ ok: false, reason: 'paused' })
    expect(await count('rating')).toBe(0)
  })

  it('save_rating rejects tree of another round', async () => {
    const { save } = await setup()
    const other = await makeRound(db)
    const foreign = await addTree(db, other.id, 'Fremd')
    expect(await save({ treeId: foreign.id, shownPosition: 1 })).toEqual({ ok: false, reason: 'tree_gone' })
    expect(await save({ treeId: '00000000-0000-0000-0000-000000000000', shownPosition: 1 })).toEqual({ ok: false, reason: 'tree_gone' })
    expect(await count('rating')).toBe(0)
  })

  it('rejects a participant of another round', async () => {
    const { a, save } = await setup()
    const other = await makeRound(db)
    const stranger = await addParticipant(db, other.id)
    expect(await save({ treeId: a.id, shownPosition: 1 }, stranger)).toEqual({ ok: false, reason: 'tree_gone' })
    expect(await count('rating')).toBe(0)
  })

  it('rejects an unknown round', async () => {
    const { a, save, participant } = await setup()
    expect(await save({ treeId: a.id, shownPosition: 1 }, participant, '00000000-0000-0000-0000-000000000000')).toEqual({
      ok: false,
      reason: 'tree_gone',
    })
  })

  it('save_rating rejects incomplete or invalid values', async () => {
    const { a, save, criteria, all } = await setup()
    const [first, ...rest] = criteria
    expect(await save({ treeId: a.id, shownPosition: 1, values: {} })).toEqual({ ok: false, reason: 'incomplete' })
    expect(await save({ treeId: a.id, shownPosition: 1, values: { [first]: 3 } })).toEqual({ ok: false, reason: 'incomplete' })
    expect(await save({ treeId: a.id, shownPosition: 1, values: { ...all, [rest[0]]: 0 } })).toEqual({ ok: false, reason: 'incomplete' })
    expect(await save({ treeId: a.id, shownPosition: 1, values: { ...all, [rest[0]]: 6 } })).toEqual({ ok: false, reason: 'incomplete' })
    expect(await save({ treeId: a.id, shownPosition: 1, values: { ...all, [rest[0]]: 3.5 } })).toEqual({ ok: false, reason: 'incomplete' })
    expect(await save({ treeId: a.id, shownPosition: 1, values: { ...all, [rest[0]]: 'x' as unknown as number } })).toEqual({
      ok: false,
      reason: 'incomplete',
    })
    expect(await count('rating')).toBe(0)
    expect(await count('rating_value')).toBe(0)
  })

  it('save_rating upserts and drops values of removed criteria', async () => {
    const { round, a, save, criteria, all } = await setup()
    expect(await save({ treeId: a.id, shownPosition: 1, praise: 'Erst', values: all })).toMatchObject({ ok: true })
    const ratingId = await scalar<string>(db, `select id from rating where tree_id = $1`, [a.id])

    // Second save: same rating row, new praise and values
    const changed = Object.fromEntries(criteria.map((c, i) => [c, i + 1]))
    expect(await save({ treeId: a.id, shownPosition: 1, praise: null, values: changed })).toMatchObject({ ok: true })
    expect(await count('rating')).toBe(1)
    expect(await scalar(db, `select id from rating where tree_id = $1`, [a.id])).toBe(ratingId)
    expect(await scalar(db, `select praise from rating where id = $1`, [ratingId])).toBeNull()
    expect(await scalar(db, `select updated_at > created_at or updated_at = created_at from rating where id = $1`, [ratingId])).toBe(true)
    const stored = await rows<{ criterion_id: string; value: number }>(db, `select criterion_id, value from rating_value where rating_id = $1`, [ratingId])
    expect(Object.fromEntries(stored.map((r) => [r.criterion_id, r.value]))).toEqual(changed)

    // A criterion is removed (round back to setup); the next save only carries the remaining ones
    await setStatus(db, round.id, 'setup')
    await scalar(db, `select delete_criterion($1, $2)`, [round.id, criteria[2]])
    await setStatus(db, round.id, 'active')
    const remaining = Object.fromEntries(criteria.slice(0, 2).map((c) => [c, 5]))
    expect(await save({ treeId: a.id, shownPosition: 1, values: remaining })).toMatchObject({ ok: true })
    const after = await rows<{ criterion_id: string; value: number }>(db, `select criterion_id, value from rating_value where rating_id = $1`, [ratingId])
    expect(Object.fromEntries(after.map((r) => [r.criterion_id, r.value]))).toEqual(remaining)
  })

  it('ignores values for criteria that are not part of the round', async () => {
    const { a, save, all } = await setup()
    const other = await makeRound(db)
    const [foreign] = await criteriaIds(db, other.id)
    expect(await save({ treeId: a.id, shownPosition: 1, values: { ...all, [foreign]: 5 } })).toMatchObject({ ok: true })
    expect(await count('rating_value')).toBe(Object.keys(all).length)
  })
})
