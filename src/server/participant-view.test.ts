import { beforeEach, expect, it } from 'vitest'
import { createTestDb } from '@/test/db'
import { seedRound, treeInput } from '@/test/factories'
import type { Db } from '@/db/types'
import { listCriteria } from './criteria'
import { joinRound } from './participants'
import { getTreeListItems } from './participant-view'
import { saveRating } from './ratings'
import { addTree } from './trees'

let db: Db
beforeEach(async () => {
  db = await createTestDb()
})

it('lists trees by name with per-tree state', async () => {
  const t = await seedRound(db, { preset: 'simple', status: 'active' })
  const [gesamt] = await listCriteria(db, t.id)
  const w1 = await addTree(db, t.id, treeInput('Nordmanntanne', { description: 'Dicht & gerade' }))
  await addTree(db, t.id, treeInput('Blaufichte'))
  const { participant } = await joinRound(db, t.id, 'Anna')
  await saveRating(db, { participantId: participant.id, treeId: w1.id, values: { [gesamt.id]: 4 }, praise: null })

  expect(await getTreeListItems(db, t, participant.id)).toEqual([
    { position: 1, title: 'Nordmanntanne', facts: null, description: 'Dicht & gerade', state: 'done', href: `/runde/${t.code}/baum/1` },
    { position: 2, title: 'Blaufichte', facts: null, description: null, state: 'open', href: `/runde/${t.code}/baum/2` },
  ])
})
