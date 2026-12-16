import type { PGlite } from '@electric-sql/pglite'
import { beforeEach, describe, expect, it } from 'vitest'
import { createSqlDb } from '@/test/sql-db'
import { addParticipant, addTree, makeRound, rows, scalar, setStatus, type Criterion } from './helpers'

let db: PGlite
beforeEach(async () => {
  db = await createSqlDb()
})

type WithBonus = Criterion & { bonus?: boolean }
const HB: WithBonus[] = [
  { name: 'Nadeldichte', weight: 1 },
  { name: 'Beleuchtung', weight: 1 },
  { name: 'Zusätzliche Elemente (Krippe etc.)', weight: 1, bonus: true },
  { name: 'USPs & Easter Eggs', weight: 1, bonus: true },
]

async function setup() {
  const round = await makeRound(db, HB as Criterion[])
  const tree = await addTree(db, round.id, 'Familie Huber')
  const guest = await addParticipant(db, round.id)
  const crit = await rows<{ id: string; bonus: boolean }>(
    db,
    `select id, bonus from rating_criteria where round_id = $1 order by position`,
    [round.id],
  )
  await setStatus(db, round.id, 'active')
  const main = crit.filter((c) => !c.bonus).map((c) => c.id)
  const bonus = crit.filter((c) => c.bonus).map((c) => c.id)
  const save = (values: Record<string, unknown>, beer: unknown = null, schnaps: unknown = null) =>
    scalar<Record<string, unknown>>(db, `select save_rating($1, $2, $3, 1, null, $4::jsonb, $5, $6)`, [
      round.id,
      guest,
      tree.id,
      JSON.stringify(values),
      beer,
      schnaps,
    ])
  const mainValues = Object.fromEntries(main.map((id) => [id, 4]))
  return { round, tree, guest, main, bonus, save, mainValues }
}

describe('bonus criteria', () => {
  it('create_round reads the bonus flag (default false)', async () => {
    const round = await makeRound(db, HB as Criterion[])
    const flags = await rows<{ bonus: boolean }>(
      db,
      `select bonus from rating_criteria where round_id = $1 order by position`,
      [round.id],
    )
    expect(flags.map((f) => f.bonus)).toEqual([false, false, true, true])
  })

  it('apply_preset reads the bonus flag', async () => {
    const round = await makeRound(db)
    const result = await scalar<{ ok: boolean }>(db, `select apply_preset($1, $2::jsonb)`, [round.id, JSON.stringify(HB)])
    expect(result).toEqual({ ok: true })
    const flags = await rows<{ bonus: boolean }>(
      db,
      `select bonus from rating_criteria where round_id = $1 order by position`,
      [round.id],
    )
    expect(flags.map((f) => f.bonus)).toEqual([false, false, true, true])
  })

  it('add_criterion takes p_bonus (default false)', async () => {
    const round = await makeRound(db)
    const plain = await scalar<{ bonus: boolean }>(db, `select to_jsonb(add_criterion($1, 'Duft'))`, [round.id])
    const extra = await scalar<{ bonus: boolean }>(db, `select to_jsonb(add_criterion($1, 'Extra', true))`, [round.id])
    expect(plain.bonus).toBe(false)
    expect(extra.bonus).toBe(true)
  })

  it('refuses to start with only bonus criteria', async () => {
    const round = await makeRound(db, [{ name: 'Extra', weight: 1, bonus: true } as Criterion])
    await addTree(db, round.id, 'A')
    const result = await scalar<{ ok: boolean }>(db, `select set_round_status($1, 'active')`, [round.id])
    expect(result.ok).toBe(false)
    const ok = await makeRound(db, HB as Criterion[])
    expect(await scalar(db, `select set_round_status($1, 'active')`, [ok.id])).toEqual({ ok: true })
  })
})

describe('save_rating with bonus and drinks', () => {
  it('accepts a rating without bonus values and counts only main values', async () => {
    const { round, guest, save, mainValues, main } = await setup()
    expect(await save(mainValues)).toMatchObject({ ok: true })
    const counts = await scalar<{ valueCount: number }[]>(db, `select rating_value_counts($1, $2)`, [round.id, guest])
    expect(counts.map((c) => c.valueCount)).toEqual([main.length])
  })

  it('does not count bonus values in rating_value_counts', async () => {
    const { round, bonus, save, mainValues, main } = await setup()
    expect(await save({ ...mainValues, [bonus[0]]: 3 })).toMatchObject({ ok: true })
    const counts = await scalar<{ valueCount: number }[]>(db, `select rating_value_counts($1)`, [round.id])
    expect(counts[0].valueCount).toBe(main.length)
    expect(await scalar(db, `select count(*)::int from rating_value`)).toBe(main.length + 1)
  })

  it('rejects a bonus value outside 1..5 or not an integer', async () => {
    const { bonus, save, mainValues } = await setup()
    expect(await save({ ...mainValues, [bonus[0]]: 6 })).toEqual({ ok: false, reason: 'incomplete' })
    expect(await save({ ...mainValues, [bonus[0]]: 0 })).toEqual({ ok: false, reason: 'incomplete' })
    expect(await save({ ...mainValues, [bonus[0]]: 2.5 })).toEqual({ ok: false, reason: 'incomplete' })
    expect(await scalar(db, `select count(*)::int from rating`)).toBe(0)
  })

  it('still requires every main criterion', async () => {
    const { main, save, mainValues } = await setup()
    const { [main[0]]: _skip, ...rest } = mainValues
    void _skip
    expect(await save(rest)).toEqual({ ok: false, reason: 'incomplete' })
  })

  it('rejects drinks outside 0..99', async () => {
    const { save, mainValues } = await setup()
    expect(await save(mainValues, 100)).toEqual({ ok: false, reason: 'incomplete' })
    expect(await save(mainValues, 1, -1)).toEqual({ ok: false, reason: 'incomplete' })
    expect(await scalar(db, `select count(*)::int from rating`)).toBe(0)
  })

  it('stores drinks and load_round_ratings returns them (null when not given)', async () => {
    const { round, bonus, save, mainValues } = await setup()
    expect(await save({ ...mainValues, [bonus[1]]: 5 }, 2, 0)).toMatchObject({ ok: true })
    let ratings = await scalar<{ beer: number | null; schnaps: number | null }[]>(db, `select load_round_ratings($1)`, [round.id])
    expect(ratings[0]).toMatchObject({ beer: 2, schnaps: 0 })
    expect(await save(mainValues)).toMatchObject({ ok: true })
    ratings = await scalar(db, `select load_round_ratings($1)`, [round.id])
    expect(ratings[0].beer).toBeNull()
    expect(ratings[0].schnaps).toBeNull()
    // a re-save without the bonus key removes the old bonus value
    expect(await scalar(db, `select count(*)::int from rating_value`)).toBe(2)
  })
})
