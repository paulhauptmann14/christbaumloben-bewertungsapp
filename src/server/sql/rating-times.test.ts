import type { PGlite } from '@electric-sql/pglite'
import { beforeEach, expect, it } from 'vitest'
import { createSqlDb } from '@/test/sql-db'
import { addParticipant, addTree, criteriaIds, makeRound, scalar, setStatus } from './helpers'

let db: PGlite
beforeEach(async () => {
  db = await createSqlDb()
})

type Loaded = {
  participantId: string
  treeId: string
  values: Record<string, number>
  beer: number | null
  schnaps: number | null
  beerName: string | null
  schnapsName: string | null
  createdAt: string
  updatedAt: string
}

it('load_round_ratings also returns when each rating was created and last saved, keeping every other key', async () => {
  const round = await makeRound(db)
  const tree = await addTree(db, round.id, 'Familie Huber')
  const guest = await addParticipant(db, round.id)
  await setStatus(db, round.id, 'active')
  const values = JSON.stringify(Object.fromEntries((await criteriaIds(db, round.id)).map((c) => [c, 4])))
  await scalar(db, `select save_rating($1, $2, $3, 1, null, $4::jsonb, 2, 1, 'Helles', null)`, [round.id, guest, tree.id, values])
  await db.query(`update rating set created_at = '2026-12-20T19:00:00Z', updated_at = '2026-12-20T19:30:00Z'`)

  const [rating] = await scalar<Loaded[]>(db, `select load_round_ratings($1)`, [round.id])
  expect(Object.keys(rating).sort()).toEqual(
    ['beer', 'beerName', 'createdAt', 'participantId', 'schnaps', 'schnapsName', 'treeId', 'updatedAt', 'values'].sort(),
  )
  expect(rating).toMatchObject({ participantId: guest, treeId: tree.id, beer: 2, schnaps: 1, beerName: 'Helles', schnapsName: null })
  expect(new Date(rating.createdAt).toISOString()).toBe('2026-12-20T19:00:00.000Z')
  expect(new Date(rating.updatedAt).toISOString()).toBe('2026-12-20T19:30:00.000Z')
})
