import type { PGlite } from '@electric-sql/pglite'
import { beforeEach, expect, it } from 'vitest'
import { CRITERION_WEIGHTS } from '@/lib/runde/rules'
import { createSqlDb } from '@/test/sql-db'
import { makeRound, scalar } from './helpers'

let db: PGlite
beforeEach(async () => {
  db = await createSqlDb()
})

const firstCriterion = async (roundId: string) =>
  scalar<string>(db, `select id from rating_criteria where round_id = $1 order by position limit 1`, [roundId])

it('accepts every weight the UI offers and nothing outside it', async () => {
  const round = await makeRound(db)
  const id = await firstCriterion(round.id)
  for (const weight of CRITERION_WEIGHTS) {
    await db.query(`update rating_criteria set weight = $1 where id = $2`, [weight, id])
  }
  const max = Math.max(...CRITERION_WEIGHTS)
  await expect(db.query(`update rating_criteria set weight = 0 where id = $1`, [id])).rejects.toThrow(/weight/)
  await expect(db.query(`update rating_criteria set weight = $1 where id = $2`, [max + 1, id])).rejects.toThrow(/weight/)
})
