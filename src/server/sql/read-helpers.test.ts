import type { PGlite } from '@electric-sql/pglite'
import { beforeEach, describe, expect, it } from 'vitest'
import { createSqlDb } from '@/test/sql-db'
import { addParticipant, addTree, criteriaIds, makeRound, scalar, setStatus } from './helpers'

let db: PGlite
beforeEach(async () => {
  db = await createSqlDb()
})

async function setup() {
  const round = await makeRound(db)
  const a = await addTree(db, round.id, 'A')
  const b = await addTree(db, round.id, 'B')
  const p1 = await addParticipant(db, round.id, 'Anna')
  const p2 = await addParticipant(db, round.id, 'Ben')
  const criteria = await criteriaIds(db, round.id)
  await setStatus(db, round.id, 'active')
  const save = (who: string, treeId: string, position: number, stars: number, praise: string | null = null) =>
    scalar(db, `select save_rating($1, $2, $3, $4, $5, $6::jsonb)`, [
      round.id,
      who,
      treeId,
      position,
      praise,
      JSON.stringify(Object.fromEntries(criteria.map((c) => [c, stars]))),
    ])
  return { round, a, b, p1, p2, criteria, save }
}

describe('load_round_ratings', () => {
  it('returns one entry per rating with all criterion values', async () => {
    const { round, a, b, p1, p2, criteria, save } = await setup()
    await save(p1, a.id, 1, 5)
    await save(p2, a.id, 1, 3)
    await save(p1, b.id, 2, 4)
    const result = await scalar<{ participantId: string; treeId: string; values: Record<string, number> }[]>(
      db,
      `select load_round_ratings($1)`,
      [round.id],
    )
    expect(result).toHaveLength(3)
    const mine = result.find((r) => r.participantId === p2)
    expect(mine?.treeId).toBe(a.id)
    expect(Object.keys(mine!.values).sort()).toEqual([...criteria].sort())
    expect(Object.values(mine!.values)).toEqual([3, 3, 3])
  })

  it('is empty without ratings and ignores other rounds', async () => {
    const { round, a, p1, save } = await setup()
    await save(p1, a.id, 1, 5)
    const other = await makeRound(db)
    expect(await scalar(db, `select load_round_ratings($1)`, [other.id])).toEqual([])
    expect(await scalar<unknown[]>(db, `select load_round_ratings($1)`, [round.id])).toHaveLength(1)
  })

  it('is one value however many ratings exist (no row limit applies)', async () => {
    const round = await makeRound(db)
    const t = await addTree(db, round.id, 'A')
    await setStatus(db, round.id, 'active')
    const criteria = await criteriaIds(db, round.id)
    for (let i = 0; i < 1100; i++) {
      const p = await addParticipant(db, round.id, `G${i}`)
      await scalar(db, `select save_rating($1, $2, $3, 1, null, $4::jsonb)`, [
        round.id,
        p,
        t.id,
        JSON.stringify(Object.fromEntries(criteria.map((c) => [c, 5]))),
      ])
    }
    expect(await scalar<unknown[]>(db, `select load_round_ratings($1)`, [round.id])).toHaveLength(1100)
  }, 60_000)
})

describe('rating_value_counts', () => {
  it('counts values per rating, for the round or one guest', async () => {
    const { round, a, b, p1, p2, criteria, save } = await setup()
    await save(p1, a.id, 1, 5)
    await save(p2, b.id, 2, 2)
    const all = await scalar<{ participantId: string; treeId: string; valueCount: number }[]>(
      db,
      `select rating_value_counts($1)`,
      [round.id],
    )
    expect(all).toHaveLength(2)
    expect(all.every((r) => r.valueCount === criteria.length)).toBe(true)
    const one = await scalar<{ participantId: string }[]>(db, `select rating_value_counts($1, $2)`, [round.id, p1])
    expect(one).toHaveLength(1)
    expect(one[0].participantId).toBe(p1)
  })

  it('counts a rating without values as 0 and ignores guests of other rounds', async () => {
    const { round, a, p1 } = await setup()
    await db.query(`insert into rating (participant_id, tree_id) values ($1, $2)`, [p1, a.id])
    expect(await scalar(db, `select rating_value_counts($1)`, [round.id])).toEqual([
      { participantId: p1, treeId: a.id, valueCount: 0 },
    ])
    const other = await makeRound(db)
    expect(await scalar(db, `select rating_value_counts($1, $2)`, [other.id, p1])).toEqual([])
  })
})

describe('tree_praise', () => {
  it('groups praise per tree without authors and skips empty praise', async () => {
    const { round, a, b, p1, p2, save } = await setup()
    await save(p1, a.id, 1, 5, 'Traumhaft')
    await save(p2, a.id, 1, 4, 'Schön')
    await save(p1, b.id, 2, 3, null)
    await save(p2, b.id, 2, 3, '')
    const praise = await scalar<Record<string, string[]>>(db, `select tree_praise($1)`, [round.id])
    expect(Object.keys(praise)).toEqual([a.id])
    expect([...praise[a.id]].sort()).toEqual(['Schön', 'Traumhaft'])
  })

  it('is an empty object without praise', async () => {
    const { round } = await setup()
    expect(await scalar(db, `select tree_praise($1)`, [round.id])).toEqual({})
  })
})
