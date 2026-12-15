import { describe, expect, it } from 'vitest'
import { computeResults, formatScaled, formatScore, toScale, type ResultsInput } from './results'

const tree = (id: string, position: number, name = `Baum ${id}`) => ({
  id, position, name,
  description: 'Dicht gewachsen' as string | null,
})
const criteria = [
  { id: 'c1', name: 'Aroma', position: 1, weight: 1 },
  { id: 'c2', name: 'Gesamt', position: 2, weight: 1 },
]

function input(partial: Partial<ResultsInput>): ResultsInput {
  return { trees: [], criteria, ratings: [], ...partial }
}

describe('computeResults', () => {
  it('averages per person first, then across people', () => {
    const r = computeResults(input({
      trees: [tree('a', 1)],
      ratings: [
        { participantId: 'p1', treeId: 'a', values: { c1: 4, c2: 5 } },
        { participantId: 'p2', treeId: 'a', values: { c1: 3, c2: 3 } },
      ],
    }))
    expect(r.trees[0].score).toBeCloseTo(3.75)
    expect(r.trees[0].criterionAverages).toEqual({ c1: 3.5, c2: 4 })
    expect(r.trees[0].ratingCount).toBe(2)
  })

  it('ignores incomplete ratings', () => {
    const r = computeResults(input({
      trees: [tree('a', 1)],
      ratings: [
        { participantId: 'p1', treeId: 'a', values: { c1: 5 } },
        { participantId: 'p2', treeId: 'a', values: { c1: 2, c2: 2 } },
      ],
    }))
    expect(r.trees[0].score).toBe(2)
    expect(r.trees[0].ratingCount).toBe(1)
  })

  it('ranks with shared ranks on ties and unrated trees last', () => {
    const r = computeResults(input({
      trees: [tree('a', 1), tree('b', 2), tree('c', 3), tree('d', 4)],
      ratings: [
        { participantId: 'p1', treeId: 'a', values: { c1: 3, c2: 3 } },
        { participantId: 'p1', treeId: 'b', values: { c1: 4, c2: 4 } },
        { participantId: 'p1', treeId: 'c', values: { c1: 4, c2: 4 } },
      ],
    }))
    expect(r.trees.map((w) => [w.position, w.rank])).toEqual([[2, 1], [3, 1], [1, 3], [4, null]])
    expect(r.trees[3].score).toBeNull()
  })

  it('carries name, label and description of each tree', () => {
    const r = computeResults(input({ trees: [tree('a', 1, 'Nordmanntanne')] }))
    expect(r.trees[0]).toMatchObject({ label: 'Baum #1', name: 'Nordmanntanne', description: 'Dicht gewachsen' })
  })

  it('weights criteria per person before averaging across people', () => {
    const r = computeResults(input({
      trees: [tree('a', 1)],
      criteria: [
        { id: 'c1', name: 'Aussehen', position: 1, weight: 5 },
        { id: 'c2', name: 'Geschmack', position: 2, weight: 20 },
      ],
      ratings: [
        { participantId: 'p1', treeId: 'a', values: { c1: 1, c2: 5 } },
        { participantId: 'p2', treeId: 'a', values: { c1: 5, c2: 5 } },
      ],
    }))
    // p1: (1·5 + 5·20) / 25 = 4.2, p2: 5 → 4.6
    expect(r.trees[0].score).toBeCloseTo(4.6)
    expect(r.trees[0].criterionAverages).toEqual({ c1: 3, c2: 5 })
  })

  it('returns criteria sorted by position', () => {
    const r = computeResults(input({ criteria: [criteria[1], criteria[0]] }))
    expect(r.criteria.map((c) => c.name)).toEqual(['Aroma', 'Gesamt'])
  })
})

describe('toScale', () => {
  it('maps the 1–5 star average onto the 0–5 score', () => {
    expect(toScale(4.3, 'five')).toBeCloseTo(4.3)
    expect(toScale(5, 'five')).toBe(5)
    expect(toScale(null, 'five')).toBeNull()
  })
})

describe('formatScore', () => {
  it('uses German decimal comma with one digit', () => {
    expect(formatScore(4.55)).toBe('4,6')
    expect(formatScore(4)).toBe('4,0')
    expect(formatScore(null)).toBe('–')
  })
})

it('formats a star average as the score of the rating system', () => {
  expect(formatScaled(4, 'five')).toBe('4,0')
  expect(formatScaled(null, 'five')).toBe('–')
})
