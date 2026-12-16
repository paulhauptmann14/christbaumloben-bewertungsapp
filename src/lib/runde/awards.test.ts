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
  baseScore: null,
  bonus: null,
  rank: 1,
  ratingCount,
  criterionAverages: averages,
})

const results = (criteria: string[], trees: TreeResult[], bonusNames: string[] = []): Results => ({
  criteria: criteria.map((name, i) => ({ id: `c${i + 1}`, name, weight: 1, bonus: bonusNames.includes(name) })),
  hasBonus: bonusNames.length > 0,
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

describe('Ausführlich awards', () => {
  const main = [
    'Nadeldichte',
    'Beleuchtung',
    'Baumschmuck',
    'Form & Symmetrie',
    'Größe im Verhältnis zum Raum',
    'Geruch',
    'Gestaltung Baumspitze',
  ]
  const bonus = ['Zusätzliche Elemente (Krippe etc.)', 'USPs & Easter Eggs']

  it('titles the Ausführlich criteria', () => {
    const names = [...main, ...bonus]
    const averages = Object.fromEntries(names.map((_, i) => [`c${i + 1}`, 4]))
    const awards = computeAwards(results(names, [tree('t1', 2, averages)], bonus))
    expect(awards.map((a) => a.title)).toEqual([
      'Dichtestes Nadelkleid',
      'Hellster Glanz',
      'Schönster Schmuck',
      'Beste Form',
      'Perfekt im Raum',
      'Bester Duft',
      'Schönste Spitze',
      'Schönste Extras',
      'Bestes Easter Egg',
    ])
  })

  it('gives no bonus award when the best average is 0', () => {
    const names = ['Nadeldichte', ...bonus]
    const r = results(names, [tree('t1', 2, { c1: 4, c2: 0, c3: 0 }), tree('t2', 2, { c1: 3, c2: 0, c3: 0.5 })], bonus)
    expect(computeAwards(r).map((a) => a.title)).toEqual(['Dichtestes Nadelkleid', 'Bestes Easter Egg'])
  })

  it('still gives a main award for an average of 0', () => {
    const r = results(['Nadeldichte'], [tree('t1', 2, { c1: 0 })])
    expect(computeAwards(r)).toHaveLength(1)
  })
})
