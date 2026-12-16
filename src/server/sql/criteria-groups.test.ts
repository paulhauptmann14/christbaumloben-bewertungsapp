import type { PGlite } from '@electric-sql/pglite'
import { beforeEach, expect, it } from 'vitest'
import { createSqlDb } from '@/test/sql-db'
import { makeRound, rows, scalar, type Criterion } from './helpers'

let db: PGlite
beforeEach(async () => {
  db = await createSqlDb()
})

const HB = [
  { name: 'Nadeldichte', weight: 1 },
  { name: 'Geruch', weight: 1 },
  { name: 'Krippe', weight: 1, bonus: true },
  { name: 'Easter Eggs', weight: 1, bonus: true },
] as Criterion[]

const order = async (roundId: string) =>
  (
    await rows<{ name: string; position: number }>(
      db,
      `select name, position from rating_criteria where round_id = $1 order by position`,
      [roundId],
    )
  ).map((r) => `${r.position}:${r.name}`)

const idOf = async (roundId: string, name: string) =>
  scalar<string>(db, `select id from rating_criteria where round_id = $1 and name = $2`, [roundId, name])

it('add_criterion puts a new main criterion before the bonus criteria, a bonus one at the end', async () => {
  const round = await makeRound(db, HB)
  await db.query(`select add_criterion($1, 'Spitze')`, [round.id])
  await db.query(`select add_criterion($1, 'USP', true)`, [round.id])
  expect(await order(round.id)).toEqual(['1:Nadeldichte', '2:Geruch', '3:Spitze', '4:Krippe', '5:Easter Eggs', '6:USP'])
})

it('move_criterion only swaps within its group', async () => {
  const round = await makeRound(db, HB)
  expect(await scalar(db, `select move_criterion($1, $2, 'down')`, [round.id, await idOf(round.id, 'Geruch')])).toBe(false)
  expect(await scalar(db, `select move_criterion($1, $2, 'up')`, [round.id, await idOf(round.id, 'Krippe')])).toBe(false)
  expect(await scalar(db, `select move_criterion($1, $2, 'down')`, [round.id, await idOf(round.id, 'Krippe')])).toBe(true)
  expect(await scalar(db, `select move_criterion($1, $2, 'up')`, [round.id, await idOf(round.id, 'Geruch')])).toBe(true)
  expect(await order(round.id)).toEqual(['1:Geruch', '2:Nadeldichte', '3:Easter Eggs', '4:Krippe'])
})

it('delete_criterion keeps the last main criterion, bonus criteria may all go', async () => {
  const round = await makeRound(db, [{ name: 'Nadeldichte', weight: 1 }, { name: 'Krippe', weight: 1, bonus: true }] as Criterion[])
  const refused = await scalar<{ ok: boolean }>(db, `select delete_criterion($1, $2)`, [round.id, await idOf(round.id, 'Nadeldichte')])
  expect(refused.ok).toBe(false)
  const ok = await scalar<{ ok: boolean }>(db, `select delete_criterion($1, $2)`, [round.id, await idOf(round.id, 'Krippe')])
  expect(ok.ok).toBe(true)
  expect(await order(round.id)).toEqual(['1:Nadeldichte'])
})
