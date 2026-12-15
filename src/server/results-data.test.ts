import { beforeEach, describe, expect, it } from 'vitest'
import { createTestDb } from '@/test/db'
import { seedRound, treeInput } from '@/test/factories'
import type { Db } from '@/db/types'
import { listCriteria } from './criteria'
import { joinRound } from './participants'
import { saveRating } from './ratings'
import { listTreePraise, loadResults, loadResultsInput } from './results-data'
import { addTree } from './trees'

let db: Db
beforeEach(async () => {
  db = await createTestDb()
})

async function setup() {
  const t = await seedRound(db, { preset: 'simple', status: 'active' })
  const [gesamt] = await listCriteria(db, t.id)
  const tree = await addTree(db, t.id, treeInput('Riesling'))
  const { participant } = await joinRound(db, t.id, 'Anna')
  return { t, gesamt, tree, participant }
}

describe('loadResultsInput', () => {
  it('passes trees and criteria through and groups rating values per participant and tree', async () => {
    const { t, gesamt, tree, participant } = await setup()
    const ben = (await joinRound(db, t.id, 'Ben')).participant
    await saveRating(db, { participantId: participant.id, treeId: tree.id, values: { [gesamt.id]: 5 }, praise: null })
    await saveRating(db, { participantId: ben.id, treeId: tree.id, values: { [gesamt.id]: 4 }, praise: null })
    const data = await loadResultsInput(db, t.id)
    expect(data.trees).toMatchObject([{ id: tree.id, name: 'Riesling', position: 1 }])
    expect(data.criteria).toEqual([{ id: gesamt.id, name: 'Gesamteindruck', position: 1, weight: 1 }])
    expect(data.ratings).toEqual(
      expect.arrayContaining([
        { participantId: participant.id, treeId: tree.id, values: { [gesamt.id]: 5 } },
        { participantId: ben.id, treeId: tree.id, values: { [gesamt.id]: 4 } },
      ]),
    )
    expect(data.ratings).toHaveLength(2)
  })

  it('ignores ratings of other rounds', async () => {
    const { t, gesamt, tree, participant } = await setup()
    const other = await setup()
    await saveRating(db, { participantId: participant.id, treeId: tree.id, values: { [gesamt.id]: 5 }, praise: null })
    await saveRating(db, {
      participantId: other.participant.id, treeId: other.tree.id, values: { [other.gesamt.id]: 1 }, praise: null,
    })
    expect((await loadResultsInput(db, t.id)).ratings).toEqual([
      { participantId: participant.id, treeId: tree.id, values: { [gesamt.id]: 5 } },
    ])
  })
})

describe('loadResults', () => {
  it('shows the names to everyone, also while the round runs', async () => {
    const { t, gesamt, tree, participant } = await setup()
    await saveRating(db, { participantId: participant.id, treeId: tree.id, values: { [gesamt.id]: 4 }, praise: null })
    expect((await loadResults(db, t.id)).trees[0]).toMatchObject({ score: 4, rank: 1, name: 'Riesling' })
  })

  it('carries the description', async () => {
    const t = await seedRound(db, { preset: 'simple', status: 'active' })
    const [gesamt] = await listCriteria(db, t.id)
    const tree = await addTree(db, t.id, treeInput('Innamorati', { description: 'Dicht & gerade' }))
    const { participant } = await joinRound(db, t.id, 'Anna')
    await saveRating(db, { participantId: participant.id, treeId: tree.id, values: { [gesamt.id]: 4 }, praise: null })
    expect((await loadResults(db, t.id)).trees[0]).toMatchObject({ description: 'Dicht & gerade' })
  })
})

describe('listTreePraise', () => {
  it('groups praise per tree without any reference to the author', async () => {
    const t = await seedRound(db, { preset: 'simple', status: 'active' })
    const [gesamt] = await listCriteria(db, t.id)
    const riesling = await addTree(db, t.id, treeInput('Riesling'))
    const silvaner = await addTree(db, t.id, treeInput('Silvaner'))
    const anna = (await joinRound(db, t.id, 'Anna')).participant
    const ben = (await joinRound(db, t.id, 'Ben')).participant
    const rate = (participantId: string, treeId: string, praise: string | null) =>
      saveRating(db, { participantId, treeId, values: { [gesamt.id]: 4 }, praise })

    await rate(anna.id, riesling.id, 'Pfirsich, sehr frisch')
    await rate(ben.id, riesling.id, 'Zu sauer')
    await rate(anna.id, silvaner.id, null)

    const praise = await listTreePraise(db, t.id)
    expect(Object.keys(praise)).toEqual([riesling.id])
    expect([...praise[riesling.id]].sort()).toEqual(['Pfirsich, sehr frisch', 'Zu sauer'])
    expect(JSON.stringify(praise)).not.toMatch(/Anna|Ben|participant/)
  })

  it('ignores praise from other rounds', async () => {
    const t = await seedRound(db, { preset: 'simple', status: 'active' })
    const other = await seedRound(db, { preset: 'simple', status: 'active' })
    const [gesamt] = await listCriteria(db, other.id)
    const tree = await addTree(db, other.id, treeInput('Riesling'))
    const { participant } = await joinRound(db, other.id, 'Anna')
    await saveRating(db, { participantId: participant.id, treeId: tree.id, values: { [gesamt.id]: 4 }, praise: 'fremd' })

    expect(await listTreePraise(db, t.id)).toEqual({})
  })
})
