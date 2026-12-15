import { describe, expect, it } from 'vitest'
import { AWARD_TITLES, computeAwards } from './awards'
import type { Results, TreeResult } from './results'

const tree = (id: string, ratingCount: number, averages: Record<string, number | null>): TreeResult => ({
  treeId: id,
  position: Number(id.slice(1)),
  label: `Baum #${id.slice(1)}`,
  name: `Baum ${id}`,
  description: null,
  score: 4,
  rank: 1,
  ratingCount,
  criterionAverages: averages,
})

const results = (criteria: string[], trees: TreeResult[]): Results => ({
  criteria: criteria.map((name, i) => ({ id: `c${i + 1}`, name, weight: 1 })),
  trees,
})

describe('computeAwards', () => {
  it('gives no award for "Gesamteindruck"', () => {
    const r = results(['Gesamteindruck'], [tree('t1', 3, { c1: 5 }), tree('t2', 3, { c1: 4 })])
    expect(computeAwards(r)).toEqual([])
  })

  it('titles the known criteria and falls back to "Bester in {Name}"', () => {
    const names = ['Wuchs & Form', 'Schmuck', 'Beleuchtung', 'Spitze', 'Schnaps des Hauses', 'Lametta']
    const averages = Object.fromEntries(names.map((_, i) => [`c${i + 1}`, 4]))
    const awards = computeAwards(results(names, [tree('t1', 2, averages)]))
    expect(awards.map((a) => a.title)).toEqual([
      'Bester Wuchs',
      'Schönster Schmuck',
      'Hellster Glanz',
      'Schönste Spitze',
      'Bester Schnaps',
      'Bester in Lametta',
    ])
    expect(AWARD_TITLES['Wuchs & Form']).toBe('Bester Wuchs')
  })

  it('only counts trees with at least 2 ratings', () => {
    const r = results(['Schmuck'], [tree('t1', 1, { c1: 5 }), tree('t2', 2, { c1: 3.5 })])
    expect(computeAwards(r)).toEqual([{ criterionId: 'c1', title: 'Schönster Schmuck', treeIds: ['t2'], average: 3.5 }])
  })

  it('gives no award when no tree is eligible', () => {
    const r = results(['Schmuck'], [tree('t1', 1, { c1: 5 }), tree('t2', 0, { c1: null })])
    expect(computeAwards(r)).toEqual([])
  })

  it('shares the award on a tie', () => {
    const r = results(['Schmuck'], [tree('t1', 2, { c1: 4.5 }), tree('t2', 3, { c1: 4.5 }), tree('t3', 2, { c1: 4 })])
    expect(computeAwards(r)).toEqual([{ criterionId: 'c1', title: 'Schönster Schmuck', treeIds: ['t1', 't2'], average: 4.5 }])
  })

  it('treats averages that differ only by float noise as a tie', () => {
    const r = results(['Spitze'], [tree('t1', 3, { c1: 0.1 + 0.2 }), tree('t2', 3, { c1: 0.3 })])
    expect(computeAwards(r)[0].treeIds).toEqual(['t1', 't2'])
  })

  it('follows the criteria order of the round', () => {
    const r = results(['Spitze', 'Schmuck'], [tree('t1', 2, { c1: 3, c2: 5 })])
    expect(computeAwards(r).map((a) => a.criterionId)).toEqual(['c1', 'c2'])
  })
})
