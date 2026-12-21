import { expect, it } from 'vitest'
import { computeCertificates } from './certificates'
import { computeResults, type ResultsInput } from './results'

const criteria = [
  { id: 'c1', name: 'Schmuck', position: 1, weight: 1 },
  { id: 'c2', name: 'Gesamteindruck', position: 2, weight: 1 },
]
const input = (stars: Record<string, [number, number]>, raters = 2): ResultsInput => ({
  trees: Object.keys(stars).map((id, i) => ({ id, position: i + 1, name: `Baum ${id}`, description: null })),
  criteria,
  ratings: Object.entries(stars).flatMap(([treeId, [c1, c2]]) =>
    Array.from({ length: raters }, (_, i) => ({ participantId: `p${i}`, treeId, values: { c1, c2 } })),
  ),
})
const list = (i: ResultsInput) => computeCertificates(computeResults(i)).map((c) => [c.name, c.headline, c.awards])

it('has one certificate for each of the first three places, with the special awards on it', () => {
  expect(list(input({ a: [5, 5], b: [4, 4], c: [3, 3], d: [2, 2] }))).toEqual([
    ['Baum a', '1. Platz', ['Schönster Schmuck']],
    ['Baum b', '2. Platz', []],
    ['Baum c', '3. Platz', []],
  ])
})

it('gives a tree off the podium its own certificate for a special award', () => {
  expect(list(input({ a: [3, 5], b: [3, 5], c: [3, 5], d: [5, 1] })).at(-1)).toEqual(['Baum d', 'Schönster Schmuck', []])
})

it('gives tied trees the same place', () => {
  expect(list(input({ a: [4, 4], b: [4, 4] }, 1)).map((c) => c[1])).toEqual(['1. Platz', '1. Platz'])
})

it('has none without ratings', () => {
  expect(computeCertificates(computeResults({ ...input({ a: [1, 1] }), ratings: [] }))).toEqual([])
})
