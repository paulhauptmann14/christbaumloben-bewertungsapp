import { describe, expect, it } from 'vitest'
import { BONUS_PER_STAR, completePersonScores, computeResults, formatScaled, formatScore, toScale, type ResultsInput } from './results'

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

describe('bonus criteria', () => {
  const withBonus = [
    { id: 'c1', name: 'Nadeldichte', position: 1, weight: 1 },
    { id: 'c2', name: 'Beleuchtung', position: 2, weight: 1 },
    { id: 'b1', name: 'Krippe', position: 3, weight: 1, bonus: true },
    { id: 'b2', name: 'Easter Egg', position: 4, weight: 1, bonus: true },
  ]
  const two = input({
    trees: [tree('a', 1)],
    criteria: withBonus,
    ratings: [
      { participantId: 'p1', treeId: 'a', values: { c1: 4, c2: 4, b1: 3, b2: 2 } },
      { participantId: 'p2', treeId: 'a', values: { c1: 5, c2: 5 } },
    ],
  })

  it('adds 0,1 per bonus star to the main mean, per person, then averages', () => {
    const r = computeResults(two)
    // p1: 4 + 0.5 = 4.5; p2: 5 + 0 = 5 → 4.75
    expect(r.trees[0].baseScore).toBeCloseTo(4.5)
    expect(r.trees[0].bonus).toBeCloseTo(0.25)
    expect(r.trees[0].score).toBeCloseTo(4.75)
    expect(r.hasBonus).toBe(true)
    expect(BONUS_PER_STAR).toBe(0.1)
  })

  it('a rating without any bonus value is complete (bonus 0)', () => {
    const scores = completePersonScores(two)
    expect(scores).toHaveLength(2)
    expect(scores[1]).toMatchObject({ participantId: 'p2', base: 5, bonus: 0, score: 5 })
    expect(scores[0].bonus).toBeCloseTo(0.5)
  })

  it('needs every main criterion, never a bonus one', () => {
    const r = computeResults(
      input({
        trees: [tree('a', 1)],
        criteria: withBonus,
        ratings: [{ participantId: 'p1', treeId: 'a', values: { c1: 4, b1: 5, b2: 5 } }],
      }),
    )
    expect(r.trees[0].ratingCount).toBe(0)
    expect(r.trees[0].score).toBeNull()
    expect(r.trees[0].bonus).toBeNull()
  })

  it('averages bonus criteria with missing values as 0', () => {
    const r = computeResults(two)
    expect(r.trees[0].criterionAverages).toEqual({ c1: 4.5, c2: 4.5, b1: 1.5, b2: 1 })
    expect(r.criteria.map((c) => c.bonus)).toEqual([false, false, true, true])
  })

  it('ranks by the sum and allows totals above 5', () => {
    const r = computeResults(
      input({
        trees: [tree('a', 1), tree('b', 2)],
        criteria: withBonus,
        ratings: [
          { participantId: 'p1', treeId: 'a', values: { c1: 5, c2: 5, b1: 5, b2: 5 } },
          { participantId: 'p1', treeId: 'b', values: { c1: 5, c2: 5 } },
        ],
      }),
    )
    expect(r.trees.map((t) => [t.position, t.rank])).toEqual([[1, 1], [2, 2]])
    expect(r.trees[0].score).toBeCloseTo(6)
  })

  it('leaves bonus and baseScore null for rounds without bonus criteria', () => {
    const r = computeResults(
      input({ trees: [tree('a', 1)], ratings: [{ participantId: 'p1', treeId: 'a', values: { c1: 4, c2: 4 } }] }),
    )
    expect(r.hasBonus).toBe(false)
    expect(r.trees[0].bonus).toBeNull()
    expect(r.trees[0].baseScore).toBeNull()
    expect(r.trees[0].score).toBe(4)
  })

  it('is incomplete when there is no main criterion', () => {
    const only = [{ id: 'b1', name: 'Krippe', position: 1, weight: 1, bonus: true }]
    expect(completePersonScores({ criteria: only, ratings: [{ participantId: 'p', treeId: 'a', values: { b1: 3 } }] })).toEqual([])
  })
})

it('shows the same score the same way, whatever way the average was calculated', () => {
  // Both are 4.15; the sums only end in different floating point noise
  const noisy = [4.1499999999999995, 4.15, 4.150000000000001]
  expect(noisy.map((n) => formatScore(n))).toEqual(['4,2', '4,2', '4,2'])
  expect(formatScore(3.9499999999999997)).toBe(formatScaled(3.95, 'five'))
  expect(formatScore(4.1499)).toBe('4,1')
})
