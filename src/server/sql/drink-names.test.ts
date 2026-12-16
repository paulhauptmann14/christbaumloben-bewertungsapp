import type { PGlite } from '@electric-sql/pglite'
import { beforeEach, expect, it } from 'vitest'
import { createSqlDb } from '@/test/sql-db'
import { addParticipant, addTree, makeRound, rows, scalar, setStatus } from './helpers'

let db: PGlite
beforeEach(async () => {
  db = await createSqlDb()
})

async function setup() {
  const round = await makeRound(db)
  const tree = await addTree(db, round.id, 'Familie Huber')
  const guest = await addParticipant(db, round.id)
  await setStatus(db, round.id, 'active')
  const crit = await rows<{ id: string }>(db, `select id from rating_criteria where round_id = $1`, [round.id])
  const values = JSON.stringify(Object.fromEntries(crit.map((c) => [c.id, 4])))
  const save = (beerName: unknown, schnapsName: unknown) =>
    scalar<{ ok: boolean; reason?: string }>(
      db,
      `select save_rating($1, $2, $3, 1, null, $4::jsonb, null, null, $5, $6)`,
      [round.id, guest, tree.id, values, beerName, schnapsName],
    )
  return { round, save }
}

it('stores beer and schnaps names and returns them from load_round_ratings', async () => {
  const { round, save } = await setup()
  expect((await save('Augustiner Helles', 'Williams')).ok).toBe(true)
  const [rating] = await scalar<{ beerName: string; schnapsName: string }[]>(db, `select load_round_ratings($1)`, [round.id])
  expect(rating).toMatchObject({ beerName: 'Augustiner Helles', schnapsName: 'Williams' })
})

it('treats empty names as none and refuses names over 60 characters', async () => {
  const { round, save } = await setup()
  expect((await save('', null)).ok).toBe(true)
  const [rating] = await scalar<{ beerName: string | null; schnapsName: string | null }[]>(db, `select load_round_ratings($1)`, [round.id])
  expect(rating).toMatchObject({ beerName: null, schnapsName: null })
  expect(await save('x'.repeat(61), null)).toEqual({ ok: false, reason: 'incomplete' })
})

it('still accepts the call without names (previous app version)', async () => {
  const { round } = await setup()
  const result = await scalar<{ ok: boolean }>(
    db,
    `select save_rating(p_round_id => $1, p_participant_id => (select id from participant limit 1), p_tree_id => (select id from tree limit 1), p_shown_position => 1, p_praise => null, p_values => (select jsonb_object_agg(id::text, 3) from rating_criteria where round_id = $1), p_beer => 2, p_schnaps => null)`,
    [round.id],
  )
  expect(result.ok).toBe(true)
})
