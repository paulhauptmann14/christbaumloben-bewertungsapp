import { describe, expect, it } from 'vitest'
import { computeResults, type ResultsInput } from './results'
import { computeReview } from './review'

const criteria = [
  { id: 'c1', name: 'Aroma', position: 1, weight: 1 },
  { id: 'c2', name: 'Geschmack', position: 2, weight: 1 },
  { id: 'c3', name: 'Gesamt', position: 3, weight: 1 },
]
const tree = (id: string, position: number, name: string) => ({
  id, position, name, description: null,
})
const trees = [tree('a', 1, 'A'), tree('b', 2, 'B'), tree('c', 3, 'C'), tree('d', 4, 'D')]
const rate = (participantId: string, treeId: string, stars: number) => ({
  participantId, treeId, values: { c1: stars, c2: stars, c3: stars },
})

function review(ratings: ResultsInput['ratings'], viewerId: string | null = 'me', treeList = trees, ownTreeId: string | null = null) {
  const input = { trees: treeList, criteria, ratings }
  return computeReview(input, computeResults(input), viewerId, ownTreeId)
}

describe('computeReview', () => {
  it('compares own score with the mean of the others', () => {
    const r = review([rate('me', 'a', 5), rate('p2', 'a', 3), rate('p3', 'a', 4)])
    expect(r?.personal?.rows[0]).toEqual({ position: 1, name: 'A', mine: 5, others: 3.5 })
  })

  it('marks only differences of at least one star', () => {
    const up = review([rate('me', 'a', 5), rate('p2', 'a', 3), rate('p3', 'a', 4)])
    expect(up?.personal?.above).toEqual({ position: 1, name: 'A', mine: 5, others: 3.5 })
    const down = review([rate('me', 'a', 3), rate('p2', 'a', 3), rate('p3', 'a', 4)])
    expect(down?.personal?.below).toBeNull()
    expect(down?.personal?.above).toBeNull()
  })

  it('marks the tree liked less than the others', () => {
    const r = review([rate('me', 'a', 2), rate('p2', 'a', 4), rate('me', 'b', 3), rate('p2', 'b', 3.5)])
    expect(r?.personal?.below?.name).toBe('A')
  })

  it('ignores incomplete ratings', () => {
    const r = review([
      rate('me', 'a', 4),
      { participantId: 'me', treeId: 'b', values: { c1: 5, c2: 5 } },
      rate('p2', 'b', 2),
      rate('p2', 'a', 3),
    ])
    expect(r?.personal?.rows.map((row) => row.name)).toEqual(['A'])
  })

  it('shows "only you" as others = null and never highlights it', () => {
    const r = review([rate('me', 'c', 5)])
    expect(r?.personal?.rows[0]).toEqual({ position: 3, name: 'C', mine: 5, others: null })
    expect(r?.personal?.above).toBeNull()
    expect(r?.personal?.below).toBeNull()
  })

  it('favorite tie goes to the better group rank', () => {
    const r = review([rate('me', 'a', 5), rate('me', 'd', 5), rate('p2', 'a', 2), rate('p2', 'd', 4)])
    expect(r?.personal?.favorite).toEqual({ name: 'D', groupRank: 1 })
  })

  it('controversial and consensus need three ratings and two trees', () => {
    const one = review([rate('me', 'a', 1), rate('p2', 'a', 3), rate('p3', 'a', 5)], null)
    expect(one).toBeNull()
    const two = review([
      rate('me', 'a', 1), rate('p2', 'a', 3), rate('p3', 'a', 5),
      rate('me', 'b', 4), rate('p2', 'b', 4), rate('p3', 'b', 4),
    ], null)
    expect(two?.controversial).toEqual({ position: 1, name: 'A', min: 1, max: 5 })
    expect(two?.consensus).toEqual({ position: 2, name: 'B', min: 4, max: 4 })
  })

  it('never names the same tree as controversial and consensus', () => {
    const r = review([
      rate('me', 'a', 2), rate('p2', 'a', 3), rate('p3', 'a', 4),
      rate('me', 'b', 2), rate('p2', 'b', 3), rate('p3', 'b', 4),
    ], null)
    expect(r).toBeNull()
  })

  it('viewer without ratings gets only the group part', () => {
    const r = review([
      rate('p2', 'a', 1), rate('p3', 'a', 5), rate('p4', 'a', 3),
      rate('p2', 'b', 4), rate('p3', 'b', 4), rate('p4', 'b', 4),
    ])
    expect(r?.personal).toBeNull()
    expect(r?.controversial?.name).toBe('A')
    expect(r?.consensus?.name).toBe('B')
  })

  it('returns null when there is nothing to say', () => {
    expect(review([], 'me', [tree('a', 1, 'A')])).toBeNull()
    expect(review([{ participantId: 'me', treeId: 'a', values: { c1: 4 } }], 'me', [tree('a', 1, 'A')])).toBeNull()
  })

  it('leaks no participant ids', () => {
    const r = review([rate('me', 'a', 5), rate('p2', 'a', 3), rate('p3', 'a', 4), rate('p2', 'b', 1), rate('p3', 'b', 5), rate('me', 'b', 3)])
    const json = JSON.stringify(r)
    expect(json).not.toContain('p2')
    expect(json).not.toContain('p3')
  })
})

describe('own tree', () => {
  const two = trees.slice(0, 2)

  it('lists the own tree with what the others gave it, and says the guest was at every tree', () => {
    const r = review([rate('me', 'b', 4), rate('p2', 'a', 3), rate('p3', 'a', 5)], 'me', two, 'a')
    expect(r?.personal?.ownTree).toEqual({ position: 1, name: 'A', others: 4 })
    expect(r?.personal?.rows.map((row) => row.name)).toEqual(['B'])
    expect(r?.personal?.visitedAll).toBe(2)
  })

  it('does not claim every tree was visited while one is missing', () => {
    const r = review([rate('me', 'b', 4)], 'me', trees, 'a')
    expect(r?.personal?.visitedAll).toBeNull()
  })

  it('has no own tree when none is marked or it is gone', () => {
    expect(review([rate('me', 'a', 4), rate('me', 'b', 4)], 'me', two)?.personal).toMatchObject({ ownTree: null, visitedAll: 2 })
    expect(review([rate('me', 'a', 4)], 'me', two, 'gone')?.personal).toMatchObject({ ownTree: null, visitedAll: null })
  })
})
