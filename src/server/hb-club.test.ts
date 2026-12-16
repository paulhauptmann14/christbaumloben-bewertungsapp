import { describe, expect, it, vi } from 'vitest'
import type { Sb } from '@/db/supabase'
import { addCriterion, countCriteria, presetCriteriaJson, toCriterion } from './criteria'
import { getLastDrinks, getRating, saveGuestRating } from './ratings'

/** Chainable stand-in for a PostgREST query: every method returns itself, awaiting yields `result`. */
function query(result: Record<string, unknown>) {
  const calls: [string, unknown[]][] = []
  const q: Record<string, unknown> = new Proxy(
    {},
    {
      get(_t, prop: string) {
        if (prop === 'then') return (resolve: (v: unknown) => void) => resolve(result)
        return (...args: unknown[]) => {
          calls.push([prop, args])
          return q
        }
      },
    },
  )
  return { q, calls }
}

const ids = { round: 'r1', participant: 'p1', tree: 't1' }

describe('criteria', () => {
  it('maps the bonus flag', () => {
    const row = { id: 'c', round_id: 'r', name: 'Extra', weight: 1, position: 3, bonus: true }
    expect(toCriterion(row).bonus).toBe(true)
  })

  it('counts main criteria only', async () => {
    const { q, calls } = query({ count: 7, error: null })
    const sb = { from: vi.fn(() => ({ select: () => q })) } as unknown as Sb
    expect(await countCriteria(sb, ids.round)).toBe(7)
    expect(calls).toContainEqual(['eq', ['bonus', false]])
  })

  it('passes the bonus flag to add_criterion (default false)', async () => {
    const row = { id: 'c', round_id: 'r', name: 'Extra', weight: 1, position: 1, bonus: true }
    const rpc = vi.fn(async () => ({ data: row, error: null }))
    const sb = { rpc } as unknown as Sb
    await addCriterion(sb, 'r', 'Extra', true)
    await addCriterion(sb, 'r', 'Duft')
    expect(rpc).toHaveBeenNthCalledWith(1, 'add_criterion', { p_round_id: 'r', p_name: 'Extra', p_bonus: true })
    expect(rpc).toHaveBeenNthCalledWith(2, 'add_criterion', { p_round_id: 'r', p_name: 'Duft', p_bonus: false })
  })

  it('puts bonus (false when absent) into the preset JSON', () => {
    expect((presetCriteriaJson('classic') as unknown[])[0]).toEqual({ name: 'Wuchs & Form', weight: 1, bonus: false })
    const hb = presetCriteriaJson('detailed') as { name: string; bonus: boolean }[]
    expect(hb.filter((c) => c.bonus).map((c) => c.name)).toEqual(['Zusätzliche Elemente (Krippe etc.)', 'USPs & Easter Eggs'])
  })
})

describe('ratings', () => {
  it('sends beer and schnaps to save_rating', async () => {
    const rpc = vi.fn(async () => ({ data: { ok: true, position: 1, total: 2 }, error: null }))
    const sb = { rpc } as unknown as Sb
    await saveGuestRating(sb, {
      roundId: ids.round,
      participantId: ids.participant,
      treeId: ids.tree,
      shownPosition: 1,
      values: { a: 4 },
      praise: null,
      beer: 2,
      schnaps: null,
      beerName: 'Augustiner Helles',
      schnapsName: null,
    })
    expect(rpc).toHaveBeenCalledWith(
      'save_rating',
      expect.objectContaining({ p_beer: 2, p_schnaps: null, p_beer_name: 'Augustiner Helles', p_schnaps_name: null }),
    )
  })

  it('getRating returns drinks', async () => {
    const row = { praise: 'Schön', beer: 3, schnaps: null, beer_name: 'Helles', schnaps_name: null, rating_value: [{ criterion_id: 'a', value: 4 }] }
    const { q } = query({ data: row, error: null })
    const sb = { from: () => ({ select: () => q }) } as unknown as Sb
    expect(await getRating(sb, ids.participant, ids.tree)).toEqual({ praise: 'Schön', values: { a: 4 }, beer: 3, schnaps: null, beerName: 'Helles', schnapsName: null })
  })

  it('getLastDrinks takes the highest count of each drink over the guest\'s ratings', async () => {
    // Re-saving an earlier tree must not lower the carried-over count; a missing kind doesn't hide an earlier one
    const hit = query({ data: [{ beer: 2, schnaps: null }, { beer: 5, schnaps: 3 }, { beer: null, schnaps: 1 }], error: null })
    const sbHit = { from: () => ({ select: () => hit.q }) } as unknown as Sb
    expect(await getLastDrinks(sbHit, ids.participant)).toEqual({ beer: 5, schnaps: 3 })
    expect(hit.calls).toContainEqual(['eq', ['participant_id', ids.participant]])

    const onlyBeer = query({ data: [{ beer: 2, schnaps: null }], error: null })
    const sbBeer = { from: () => ({ select: () => onlyBeer.q }) } as unknown as Sb
    expect(await getLastDrinks(sbBeer, ids.participant)).toEqual({ beer: 2, schnaps: null })

    const none = query({ data: [], error: null })
    const sbNone = { from: () => ({ select: () => none.q }) } as unknown as Sb
    expect(await getLastDrinks(sbNone, ids.participant)).toBeNull()
  })
})
