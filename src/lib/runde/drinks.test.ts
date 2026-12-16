import { describe, expect, it } from 'vitest'
import { computeDrinks } from './drinks'
import type { ResultsInput } from './results'

const trees = [
  { id: 'a', position: 1, name: 'Familie Huber', description: null },
  { id: 'b', position: 2, name: 'Familie Meier', description: null },
  { id: 'c', position: 3, name: 'Omas Baum', description: null },
]
const rating = (
  participantId: string,
  treeId: string,
  beer?: number | null,
  schnaps?: number | null,
  beerName?: string | null,
  schnapsName?: string | null,
) => ({
  participantId, treeId, values: { c1: 4 }, beer, schnaps, beerName, schnapsName,
})
const input = (ratings: ResultsInput['ratings']): ResultsInput => ({
  trees,
  criteria: [{ id: 'c1', name: 'Gesamt', position: 1, weight: 1 }],
  ratings,
})

describe('computeDrinks', () => {
  it('is null when nobody gave drinks', () => {
    expect(computeDrinks(input([rating('p1', 'a'), rating('p2', 'a', null, null)]), 'p1')).toBeNull()
    expect(computeDrinks(input([]), null)).toBeNull()
  })

  it('averages per tree over the ratings that have the value, by position', () => {
    const d = computeDrinks(
      input([
        rating('p1', 'b', 2, 0),
        rating('p2', 'b', 4, null),
        rating('p1', 'a', 1, 1),
        rating('p3', 'b', null, null),
      ]),
      null,
    )!
    expect(d.trees).toEqual([
      { position: 1, name: 'Familie Huber', beer: 1, schnaps: 1, beerNames: [], schnapsNames: [] },
      { position: 2, name: 'Familie Meier', beer: 3, schnaps: 0, beerNames: [], schnapsNames: [] },
    ])
  })

  it('leaves out trees without any drink value and keeps a missing kind null', () => {
    const d = computeDrinks(input([rating('p1', 'c', 3, null)]), null)!
    expect(d.trees).toEqual([{ position: 3, name: 'Omas Baum', beer: 3, schnaps: null, beerNames: [], schnapsNames: [] }])
  })

  it('collects distinct names per tree: trimmed, case-insensitive, first spelling, first occurrence order', () => {
    const d = computeDrinks(
      input([
        rating('p1', 'a', 1, null, ' Augustiner Helles ', 'Williams'),
        rating('p2', 'a', null, null, 'augustiner helles', 'williams'),
        rating('p3', 'a', null, null, 'Tegernseer', '  '),
        rating('p4', 'a', null, null, '', null),
      ]),
      null,
    )!
    expect(d.trees).toEqual([
      { position: 1, name: 'Familie Huber', beer: 1, schnaps: null, beerNames: ['Augustiner Helles', 'Tegernseer'], schnapsNames: ['Williams'] },
    ])
  })

  it('keeps a tree with names but no counts, and shows up when there are only names', () => {
    const d = computeDrinks(input([rating('p1', 'b', null, null, 'Helles', null)]), 'p1')!
    expect(d.trees).toEqual([{ position: 2, name: 'Familie Meier', beer: null, schnaps: null, beerNames: ['Helles'], schnapsNames: [] }])
    // Nobody counted anything: no "Zusammen: 0 Bier · 0 Schnaps"
    expect(d.total).toBeNull()
    expect(d.mine).toBeNull()
  })

  it('sums each guest\'s highest (cumulative) count', () => {
    const d = computeDrinks(
      input([
        rating('p1', 'a', 1, 0),
        rating('p1', 'b', 3, 1),
        rating('p1', 'c', 2, 1),
        rating('p2', 'a', 2, null),
        rating('p2', 'b', 5, null),
      ]),
      null,
    )!
    expect(d.total).toEqual({ beer: 8, schnaps: 1 })
  })

  it('reports the viewer\'s own numbers, null for an anonymous or drink-less viewer', () => {
    const ratings = [rating('p1', 'a', 1, 0), rating('p1', 'b', 3, 2), rating('p2', 'a', 2, null)]
    expect(computeDrinks(input(ratings), 'p1')!.mine).toEqual({ beer: 3, schnaps: 2 })
    expect(computeDrinks(input(ratings), 'p2')!.mine).toEqual({ beer: 2, schnaps: 0 })
    expect(computeDrinks(input(ratings), 'p9')!.mine).toBeNull()
    expect(computeDrinks(input(ratings), null)!.mine).toBeNull()
  })
})
