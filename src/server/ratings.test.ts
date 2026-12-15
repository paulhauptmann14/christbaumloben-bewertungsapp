import { beforeEach, describe, expect, it } from 'vitest'
import { createTestDb } from '@/test/db'
import { forceStatus, seedRound, treeInput } from '@/test/factories'
import { locksRoundRow } from '@/test/locks'
import type { Db } from '@/db/types'
import { ratings } from '@/db/schema'
import { addCriterion, listCriteria } from './criteria'
import { joinRound } from './participants'
import { getParticipantProgress, getRating, saveGuestRating, saveRating } from './ratings'
import { addTree, deleteTree, getTreeByPosition, moveTree } from './trees'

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

describe('saveRating', () => {
  it('upserts one rating per participant and tree and replaces values', async () => {
    const { gesamt, tree, participant } = await setup()
    await saveRating(db, { participantId: participant.id, treeId: tree.id, values: { [gesamt.id]: 3 }, praise: 'Apfel' })
    await saveRating(db, { participantId: participant.id, treeId: tree.id, values: { [gesamt.id]: 5 }, praise: null })
    expect(await db.select().from(ratings)).toHaveLength(1)
    expect(await getRating(db, participant.id, tree.id)).toEqual({ praise: null, values: { [gesamt.id]: 5 } })
  })

  it('returns null when nothing was rated yet', async () => {
    const { tree, participant } = await setup()
    expect(await getRating(db, participant.id, tree.id)).toBeNull()
  })

  it('keeps only the values of the latest save', async () => {
    const { t, gesamt, tree, participant } = await setup()
    await forceStatus(db, t.id, 'setup')
    const abgang = await addCriterion(db, t.id, 'Abgang')
    const save = (values: Record<string, number>, praise: string | null) =>
      saveRating(db, { participantId: participant.id, treeId: tree.id, values, praise })

    await save({ [gesamt.id]: 3, [abgang.id]: 2 }, 'Apfel')
    expect(await getRating(db, participant.id, tree.id)).toEqual({
      praise: 'Apfel',
      values: { [gesamt.id]: 3, [abgang.id]: 2 },
    })
    await save({ [abgang.id]: 5 }, null)
    expect(await getRating(db, participant.id, tree.id)).toEqual({ praise: null, values: { [abgang.id]: 5 } })
    // A rating without values (only possible before any criterion existed) still has its praise
    await save({}, 'nur Lob')
    expect(await getRating(db, participant.id, tree.id)).toEqual({ praise: 'nur Lob', values: {} })
  })

  it('reads only the rating of this guest for this tree', async () => {
    const { t, gesamt, tree, participant } = await setup()
    const other = await addTree(db, t.id, treeInput('Silvaner'))
    const { participant: ben } = await joinRound(db, t.id, 'Ben')
    await saveRating(db, { participantId: participant.id, treeId: tree.id, values: { [gesamt.id]: 2 }, praise: 'A' })
    await saveRating(db, { participantId: ben.id, treeId: tree.id, values: { [gesamt.id]: 4 }, praise: 'B' })
    await saveRating(db, { participantId: participant.id, treeId: other.id, values: { [gesamt.id]: 5 }, praise: 'C' })
    expect(await getRating(db, participant.id, tree.id)).toEqual({ praise: 'A', values: { [gesamt.id]: 2 } })
    expect(await getRating(db, ben.id, other.id)).toBeNull()
  })
})

describe('getParticipantProgress', () => {
  it('is empty before the guest rated anything', async () => {
    const { t, participant } = await setup()
    expect((await getParticipantProgress(db, t.id, participant.id)).size).toBe(0)
  })

  it('counts only the criteria of this round', async () => {
    const { t, gesamt, tree, participant } = await setup()
    // Another round with more criteria must not make this rating look incomplete
    await seedRound(db, { preset: 'classic', status: 'active' })
    await saveRating(db, { participantId: participant.id, treeId: tree.id, values: { [gesamt.id]: 4 }, praise: null })
    expect((await getParticipantProgress(db, t.id, participant.id)).get(tree.id)).toBe('done')
  })

  it('marks ratings incomplete after a criterion is added', async () => {
    const { t, gesamt, tree, participant } = await setup()
    await saveRating(db, { participantId: participant.id, treeId: tree.id, values: { [gesamt.id]: 4 }, praise: null })
    expect((await getParticipantProgress(db, t.id, participant.id)).get(tree.id)).toBe('done')
    // Host goes back to setup and adds a criterion
    await forceStatus(db, t.id, 'setup')
    await addCriterion(db, t.id, 'Abgang')
    expect((await getParticipantProgress(db, t.id, participant.id)).get(tree.id)).toBe('incomplete')
  })
})

it('keeps a rating with its tree when the host reorders during the round', async () => {
  const { t, gesamt, tree, participant } = await setup()
  const other = await addTree(db, t.id, treeInput('Silvaner'))
  await saveRating(db, { participantId: participant.id, treeId: tree.id, values: { [gesamt.id]: 5 }, praise: 'frisch' })

  await moveTree(db, t.id, tree.id, 'down')

  expect((await getTreeByPosition(db, t.id, 1))?.id).toBe(other.id)
  expect((await getTreeByPosition(db, t.id, 2))?.id).toBe(tree.id)
  expect(await getRating(db, participant.id, tree.id)).toMatchObject({ values: { [gesamt.id]: 5 }, praise: 'frisch' })
  expect(await getRating(db, participant.id, other.id)).toBeNull()
})

describe('saveGuestRating', () => {
  const guestRating = async () => {
    const { t, gesamt, tree, participant } = await setup()
    const input = {
      roundId: t.id,
      participantId: participant.id,
      treeId: tree.id,
      shownPosition: 1,
      values: { [gesamt.id]: 4 },
      praise: 'Pfirsich',
    }
    return { t, gesamt, tree, participant, input }
  }

  it('saves while the round runs and the tree still has the number the guest saw', async () => {
    const { gesamt, tree, participant, input } = await guestRating()
    // total = trees of this round, for the way on to the next one
    const other = await seedRound(db, { preset: 'simple', status: 'active' })
    await addTree(db, other.id, treeInput('Fremd'))
    expect(await saveGuestRating(db, input)).toEqual({ ok: true, position: 1, total: 1 })
    expect(await getRating(db, participant.id, tree.id)).toEqual({ praise: 'Pfirsich', values: { [gesamt.id]: 4 } })
  })

  it('stores nothing once the host paused or ended the round', async () => {
    const { t, input } = await guestRating()
    await forceStatus(db, t.id, 'setup')
    expect(await saveGuestRating(db, input)).toEqual({ ok: false, reason: 'paused' })
    await forceStatus(db, t.id, 'finished')
    expect(await saveGuestRating(db, input)).toEqual({ ok: false, reason: 'finished' })
    expect(await db.select().from(ratings)).toEqual([])
  })

  it('stores nothing when the tree got another number since the page was rendered', async () => {
    const { t, tree, input } = await guestRating()
    await addTree(db, t.id, treeInput('Silvaner'))
    await moveTree(db, t.id, tree.id, 'down')
    expect(await saveGuestRating(db, input)).toEqual({ ok: false, reason: 'moved' })
    // Bound to the tree id: with the current number it lands on the same tree
    expect(await saveGuestRating(db, { ...input, shownPosition: 2 })).toEqual({ ok: true, position: 2, total: 2 })
    expect((await db.select().from(ratings)).map((r) => r.treeId)).toEqual([tree.id])
  })

  it('stores nothing for deleted trees or trees of another round', async () => {
    const { t, tree, input } = await guestRating()
    const other = await seedRound(db, { preset: 'simple', status: 'active' })
    const foreign = await addTree(db, other.id, treeInput('Fremd'))
    expect(await saveGuestRating(db, { ...input, treeId: foreign.id })).toEqual({ ok: false, reason: 'tree_gone' })
    await forceStatus(db, t.id, 'setup')
    await deleteTree(db, t.id, tree.id)
    await forceStatus(db, t.id, 'active')
    expect(await saveGuestRating(db, input)).toEqual({ ok: false, reason: 'tree_gone' })
    expect(await db.select().from(ratings)).toEqual([])
  })

  it('checks under a lock on the round row, so a status change or reorder is waited for', async () => {
    // PGlite can't interleave transactions (that is checked against real Postgres): make sure the
    // transaction holds a lock on the round row, which setRoundStatus and the tree moves have to wait for.
    const { t, input } = await guestRating()
    expect(await locksRoundRow(db, t.id, (tx) => saveGuestRating(tx, input))).toBe(true)
  })
})
