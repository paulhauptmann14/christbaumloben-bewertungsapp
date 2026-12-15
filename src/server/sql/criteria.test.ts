import type { PGlite } from '@electric-sql/pglite'
import { beforeEach, describe, expect, it } from 'vitest'
import { createSqlDb } from '@/test/sql-db'
import { addParticipant, addTree, criteriaIds, makeRound, rows, scalar, setStatus } from './helpers'

let db: PGlite
beforeEach(async () => {
  db = await createSqlDb()
})

const names = async (roundId: string) =>
  (await rows<{ name: string; position: number }>(db, `select name, position from rating_criteria where round_id = $1 order by position`, [roundId])).map(
    (r) => `${r.position}:${r.name}`,
  )

describe('add_criterion', () => {
  it('appends with weight 1 and next position', async () => {
    const { id } = await makeRound(db, [{ name: 'A', weight: 2 }])
    const c = await scalar<{ name: string; position: number; weight: number }>(db, `select to_jsonb(add_criterion($1, 'B'))`, [id])
    expect(c).toMatchObject({ name: 'B', position: 2, weight: 1 })
  })

  it('raises structure_locked outside setup', async () => {
    const { id } = await makeRound(db)
    await setStatus(db, id, 'active')
    await expect(scalar(db, `select add_criterion($1, 'B')`, [id])).rejects.toThrow('structure_locked')
  })
})

describe('move_criterion', () => {
  it('swaps neighbours and reports whether it moved', async () => {
    const { id } = await makeRound(db, [{ name: 'A', weight: 1 }, { name: 'B', weight: 1 }, { name: 'C', weight: 1 }])
    const [a, , c] = await criteriaIds(db, id)
    expect(await scalar(db, `select move_criterion($1, $2, 'down')`, [id, a])).toBe(true)
    expect(await names(id)).toEqual(['1:B', '2:A', '3:C'])
    expect(await scalar(db, `select move_criterion($1, $2, 'down')`, [id, c])).toBe(false)
  })

  it('raises structure_locked outside setup', async () => {
    const { id } = await makeRound(db)
    const [a] = await criteriaIds(db, id)
    await setStatus(db, id, 'finished')
    await expect(scalar(db, `select move_criterion($1, $2, 'down')`, [id, a])).rejects.toThrow('structure_locked')
  })
})

describe('delete_criterion', () => {
  it('deletes and renumbers gaplessly', async () => {
    const { id } = await makeRound(db, [{ name: 'A', weight: 1 }, { name: 'B', weight: 1 }, { name: 'C', weight: 1 }])
    const [, b] = await criteriaIds(db, id)
    expect(await scalar(db, `select delete_criterion($1, $2)`, [id, b])).toEqual({ ok: true })
    expect(await names(id)).toEqual(['1:A', '2:C'])
  })

  it('keeps the last criterion', async () => {
    const { id } = await makeRound(db, [{ name: 'A', weight: 1 }])
    const [a] = await criteriaIds(db, id)
    expect(await scalar(db, `select delete_criterion($1, $2)`, [id, a])).toEqual({
      ok: false,
      reason: 'Mindestens ein Kriterium wird gebraucht.',
    })
  })

  it('is ok for an unknown criterion and raises structure_locked outside setup', async () => {
    const { id } = await makeRound(db)
    expect(await scalar(db, `select delete_criterion($1, '00000000-0000-0000-0000-000000000000')`, [id])).toEqual({ ok: true })
    const [a] = await criteriaIds(db, id)
    await setStatus(db, id, 'active')
    await expect(scalar(db, `select delete_criterion($1, $2)`, [id, a])).rejects.toThrow('structure_locked')
  })
})

describe('apply_preset', () => {
  const NEW = JSON.stringify([{ name: 'Gesamteindruck', weight: 1 }])

  it('replaces all criteria', async () => {
    const { id } = await makeRound(db)
    expect(await scalar(db, `select apply_preset($1, $2::jsonb)`, [id, NEW])).toEqual({ ok: true })
    expect(await names(id)).toEqual(['1:Gesamteindruck'])
  })

  it('raises structure_locked outside setup', async () => {
    const { id } = await makeRound(db)
    await setStatus(db, id, 'active')
    await expect(scalar(db, `select apply_preset($1, $2::jsonb)`, [id, NEW])).rejects.toThrow('structure_locked')
    await expect(
      scalar(db, `select apply_preset('00000000-0000-0000-0000-000000000000', $1::jsonb)`, [NEW]),
    ).rejects.toThrow('structure_locked')
  })

  it('refuses once ratings exist', async () => {
    const { id } = await makeRound(db)
    const tree = await addTree(db, id, 'A')
    const p = await addParticipant(db, id)
    await db.query(`insert into rating (participant_id, tree_id) values ($1, $2)`, [p, tree.id])
    const result = await scalar<{ ok: boolean; reason: string }>(db, `select apply_preset($1, $2::jsonb)`, [id, NEW])
    expect(result.ok).toBe(false)
    expect(result.reason).toMatch(/schon Bewertungen/)
    expect(await names(id)).toHaveLength(3)
  })
})
