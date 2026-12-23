import type { PGlite } from '@electric-sql/pglite'
import { beforeEach, describe, expect, it } from 'vitest'
import { TREE_SPECIES } from '@/lib/runde/species'
import { createSqlDb } from '@/test/sql-db'
import { addTree, makeRound, scalar, setStatus, treePositions } from './helpers'

let db: PGlite
beforeEach(async () => {
  db = await createSqlDb()
})

const move = (roundId: string, treeId: string, dir: string) =>
  scalar<boolean>(db, `select move_tree($1, $2, $3)`, [roundId, treeId, dir])
const del = (roundId: string, treeId: string) => scalar<string | null>(db, `select delete_tree($1, $2)`, [roundId, treeId])

describe('add_tree', () => {
  it('appends with the next position and stores all fields', async () => {
    const { id } = await makeRound(db)
    const a = await addTree(db, id, 'A')
    const b = await addTree(db, id, 'B', { species: 'nordmann', heightCm: 250, description: 'Nur Strohsterne', photoPath: 'p/q.jpg' })
    expect(a.position).toBe(1)
    expect(b.position).toBe(2)
    const row = await scalar<Record<string, unknown>>(db, `select to_jsonb(tree) from tree where id = $1`, [b.id])
    expect(row).toMatchObject({ name: 'B', species: 'nordmann', height_cm: 250, description: 'Nur Strohsterne', photo_path: 'p/q.jpg' })
  })

  it('accepts every species the form offers', async () => {
    const { id } = await makeRound(db)
    for (const species of TREE_SPECIES) await addTree(db, id, species, { species })
    expect(await scalar<string[]>(db, `select array_agg(species::text order by position) from tree where round_id = $1`, [id])).toEqual([...TREE_SPECIES])
  })

  it('works while setup and active, and refuses new trees once finished', async () => {
    const { id } = await makeRound(db)
    expect((await addTree(db, id, 'A')).position).toBe(1)
    await setStatus(db, id, 'active')
    expect((await addTree(db, id, 'B')).position).toBe(2)
    await setStatus(db, id, 'finished')
    await expect(addTree(db, id, 'C')).rejects.toMatchObject({ message: 'round_finished', code: 'P0001' })
    expect(await treePositions(db, id)).toHaveLength(2)
    // Reopening makes it possible again
    await setStatus(db, id, 'active')
    expect((await addTree(db, id, 'C')).position).toBe(3)
  })

  it('rejects heights outside 30-600', async () => {
    const { id } = await makeRound(db)
    await setStatus(db, id, 'active')
    expect((await addTree(db, id, 'A')).position).toBe(1)
    await expect(addTree(db, id, 'X', { heightCm: 29 })).rejects.toThrow()
    await expect(addTree(db, id, 'X', { heightCm: 601 })).rejects.toThrow()
    await addTree(db, id, 'Min', { heightCm: 30 })
    await addTree(db, id, 'Max', { heightCm: 600 })
  })
})

describe('move_tree', () => {
  it('swaps neighbours, in any status', async () => {
    const { id } = await makeRound(db)
    const a = await addTree(db, id, 'A')
    await addTree(db, id, 'B')
    const c = await addTree(db, id, 'C')
    await setStatus(db, id, 'active')
    expect(await move(id, a.id, 'down')).toBe(true)
    expect((await treePositions(db, id)).map((t) => t.name)).toEqual(['B', 'A', 'C'])
    expect(await move(id, c.id, 'up')).toBe(true)
    expect((await treePositions(db, id)).map((t) => [t.name, t.position])).toEqual([['B', 1], ['C', 2], ['A', 3]])
  })

  it('returns false at the edges and for unknown trees', async () => {
    const { id } = await makeRound(db)
    const a = await addTree(db, id, 'A')
    await addTree(db, id, 'B')
    expect(await move(id, a.id, 'up')).toBe(false)
    expect(await move(id, '00000000-0000-0000-0000-000000000000', 'down')).toBe(false)
    expect((await treePositions(db, id)).map((t) => t.name)).toEqual(['A', 'B'])
  })

  it('does not touch trees of another round', async () => {
    const r1 = await makeRound(db)
    const r2 = await makeRound(db)
    const a = await addTree(db, r1.id, 'A')
    await addTree(db, r1.id, 'B')
    expect(await move(r2.id, a.id, 'down')).toBe(false)
    expect((await treePositions(db, r1.id)).map((t) => t.name)).toEqual(['A', 'B'])
  })
})

describe('delete_tree', () => {
  it('delete_tree renumbers positions gaplessly and returns photo_path', async () => {
    const { id } = await makeRound(db)
    await addTree(db, id, 'A')
    const b = await addTree(db, id, 'B', { photoPath: `${id}/b/1.jpg` })
    await addTree(db, id, 'C')
    await addTree(db, id, 'D')
    expect(await del(id, b.id)).toBe(`${id}/b/1.jpg`)
    expect((await treePositions(db, id)).map((t) => [t.name, t.position])).toEqual([['A', 1], ['C', 2], ['D', 3]])
  })

  it('returns null without photo or for an unknown tree', async () => {
    const { id } = await makeRound(db)
    const a = await addTree(db, id, 'A')
    expect(await del(id, '00000000-0000-0000-0000-000000000000')).toBeNull()
    expect(await del(id, a.id)).toBeNull()
    expect(await scalar(db, `select count(*)::int from tree`)).toBe(0)
  })

  it('raises structure_locked outside setup and keeps the tree', async () => {
    const { id } = await makeRound(db)
    const a = await addTree(db, id, 'A')
    for (const status of ['active', 'finished'] as const) {
      await setStatus(db, id, status)
      await expect(del(id, a.id)).rejects.toThrow('structure_locked')
    }
    expect(await scalar(db, `select count(*)::int from tree`)).toBe(1)
  })
})
