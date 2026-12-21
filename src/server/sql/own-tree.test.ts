import type { PGlite } from '@electric-sql/pglite'
import { beforeEach, describe, expect, it } from 'vitest'
import { createSqlDb } from '@/test/sql-db'
import { addParticipant, addTree, criteriaIds, makeRound, scalar, setStatus } from './helpers'

let db: PGlite
let round: { id: string }
let tree1: string
let tree2: string
let guest: string
beforeEach(async () => {
  db = await createSqlDb()
  round = await makeRound(db)
  tree1 = (await addTree(db, round.id, 'Huber')).id
  tree2 = (await addTree(db, round.id, 'Maier')).id
  guest = await addParticipant(db, round.id, 'Anna')
  await setStatus(db, round.id, 'active')
})

const mark = (treeId: string | null, participantId = guest, roundId = round.id) =>
  scalar<{ ok: boolean; reason?: string }>(db, `select set_own_tree($1, $2, $3)`, [roundId, participantId, treeId])
const ownTree = () => scalar<string | null>(db, `select own_tree_id from participant where id = $1`, [guest])
async function rate(treeId: string, position: number, praise: string | null = null) {
  const values = Object.fromEntries((await criteriaIds(db, round.id)).map((id) => [id, 5]))
  return scalar<{ ok: boolean }>(db, `select save_rating($1, $2, $3, $4, $5, $6::jsonb)`, [
    round.id, guest, treeId, position, praise, JSON.stringify(values),
  ])
}
const ratedTrees = async () =>
  (await scalar<{ treeId: string }[]>(db, `select load_round_ratings($1)`, [round.id])).map((r) => r.treeId).sort()

describe('set_own_tree', () => {
  it('marks one tree, moves the mark and takes it back', async () => {
    expect(await mark(tree1)).toEqual({ ok: true })
    expect(await ownTree()).toBe(tree1)
    expect(await mark(tree2)).toEqual({ ok: true })
    expect(await ownTree()).toBe(tree2)
    expect(await mark(null)).toEqual({ ok: true })
    expect(await ownTree()).toBeNull()
  })

  it('only works while the round runs', async () => {
    await setStatus(db, round.id, 'setup')
    expect(await mark(tree1)).toEqual({ ok: false, reason: 'paused' })
    await setStatus(db, round.id, 'finished')
    expect(await mark(tree1)).toEqual({ ok: false, reason: 'finished' })
    expect(await ownTree()).toBeNull()
  })

  it('refuses trees and guests of another round', async () => {
    const other = await makeRound(db)
    const foreign = (await addTree(db, other.id, 'Fremd')).id
    await setStatus(db, other.id, 'active')
    expect(await mark(foreign)).toEqual({ ok: false, reason: 'tree_gone' })
    expect(await mark(foreign, guest, other.id)).toEqual({ ok: false, reason: 'tree_gone' })
    expect(await ownTree()).toBeNull()
  })

  it('keeps the guest when their tree is deleted', async () => {
    await mark(tree1)
    await db.query(`delete from tree where id = $1`, [tree1])
    expect(await ownTree()).toBeNull()
  })
})

describe('ratings of the own tree', () => {
  it('count neither in the results nor in the praise, and come back when the mark is taken back', async () => {
    await rate(tree1, 1, 'Mein schönster')
    await rate(tree2, 2, 'Toll')
    await mark(tree1)
    expect(await ratedTrees()).toEqual([tree2])
    expect(await scalar(db, `select tree_praise($1)`, [round.id])).toEqual({ [tree2]: ['Toll'] })
    await mark(null)
    expect(await ratedTrees()).toEqual([tree1, tree2].sort())
  })
})
