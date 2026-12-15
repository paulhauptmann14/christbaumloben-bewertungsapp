import { beforeEach, expect, it } from 'vitest'
import { createTestDb } from '@/test/db'
import { forceStatus, seedRound, treeInput } from '@/test/factories'
import { StructureLockedError } from './structure'
import type { Db } from '@/db/types'
import {
  addTree,
  deleteTree,
  getTreeById,
  getTreeByPosition,
  listTrees,
  moveTree,
  updateTree,
} from './trees'

let db: Db
beforeEach(async () => {
  db = await createTestDb()
})
const names = async (roundId: string) =>
  (await listTrees(db, roundId)).map((x) => `${x.position}:${x.name}`)

it('numbers trees automatically', async () => {
  const t = await seedRound(db)
  await addTree(db, t.id, treeInput('A'))
  await addTree(db, t.id, treeInput('B'))
  await addTree(db, t.id, treeInput('C', { description: 'Dicht' }))
  expect(await names(t.id)).toEqual(['1:A', '2:B', '3:C'])
  expect(await getTreeByPosition(db, t.id, 3)).toMatchObject(treeInput('C', { description: 'Dicht' }))
  expect(await getTreeByPosition(db, t.id, 4)).toBeNull()
})

it('stores the description on add and update and clears it again', async () => {
  const t = await seedRound(db)
  const a = await addTree(db, t.id, treeInput('A', { description: 'Dicht & gerade' }))
  expect(await getTreeByPosition(db, t.id, 1)).toMatchObject({ description: 'Dicht & gerade' })
  await updateTree(db, t.id, a.id, treeInput('A', { description: 'Buschig' }))
  expect(await getTreeById(db, t.id, a.id)).toMatchObject({ description: 'Buschig' })
  await updateTree(db, t.id, a.id, treeInput('A'))
  expect(await getTreeById(db, t.id, a.id)).toMatchObject({ description: null })
})

it('closes gaps after deleting', async () => {
  const t = await seedRound(db)
  await addTree(db, t.id, treeInput('A'))
  const b = await addTree(db, t.id, treeInput('B'))
  await addTree(db, t.id, treeInput('C'))
  await deleteTree(db, t.id, b.id)
  expect(await names(t.id)).toEqual(['1:A', '2:C'])
})

it('moves trees up and down and ignores moves past the edges', async () => {
  const t = await seedRound(db)
  const a = await addTree(db, t.id, treeInput('A'))
  await addTree(db, t.id, treeInput('B'))
  const c = await addTree(db, t.id, treeInput('C'))
  await moveTree(db, t.id, c.id, 'up')
  expect(await names(t.id)).toEqual(['1:A', '2:C', '3:B'])
  await moveTree(db, t.id, a.id, 'up')
  await moveTree(db, t.id, a.id, 'down')
  expect(await names(t.id)).toEqual(['1:C', '2:A', '3:B'])
})

it('only touches trees of the given round', async () => {
  const t = await seedRound(db)
  const other = await seedRound(db)
  const a = await addTree(db, t.id, treeInput('A'))
  await updateTree(db, other.id, a.id, treeInput('Hacked'))
  await deleteTree(db, other.id, a.id)
  expect(await names(t.id)).toEqual(['1:A'])
  await updateTree(db, t.id, a.id, treeInput('A2', { description: 'neu' }))
  expect(await names(t.id)).toEqual(['1:A2'])
})

it('finds a tree by id only within its round', async () => {
  const t = await seedRound(db)
  const other = await seedRound(db)
  const a = await addTree(db, t.id, treeInput('A'))
  expect(await getTreeById(db, t.id, a.id)).toMatchObject({ name: 'A', position: 1 })
  expect(await getTreeById(db, other.id, a.id)).toBeNull()
})

it('refuses to delete trees once the round has started', async () => {
  const t = await seedRound(db)
  const a = await addTree(db, t.id, treeInput('A'))
  await addTree(db, t.id, treeInput('B'))
  await forceStatus(db, t.id, 'active')
  await expect(deleteTree(db, t.id, a.id)).rejects.toThrow(StructureLockedError)
  // Adding and editing stay allowed
  await addTree(db, t.id, treeInput('C'))
  await updateTree(db, t.id, a.id, treeInput('A2'))
  expect(await names(t.id)).toEqual(['1:A2', '2:B', '3:C'])
})

it('reorders trees while the round runs – the order follows what is poured', async () => {
  const t = await seedRound(db)
  const a = await addTree(db, t.id, treeInput('A'))
  await addTree(db, t.id, treeInput('B'))
  await forceStatus(db, t.id, 'active')
  await moveTree(db, t.id, a.id, 'down')
  expect(await names(t.id)).toEqual(['1:B', '2:A'])
  await forceStatus(db, t.id, 'finished')
  await moveTree(db, t.id, a.id, 'up')
  expect(await names(t.id)).toEqual(['1:A', '2:B'])
})
