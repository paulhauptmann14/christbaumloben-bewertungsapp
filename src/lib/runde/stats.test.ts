import { describe, expect, it } from 'vitest'
import { computeResults, type ResultsInput } from './results'
import { computeStats, type GuestTitle, type TreeTitle } from './stats'

const trees = [
  { id: 'a', position: 1, name: 'Familie Huber', description: null },
  { id: 'b', position: 2, name: 'Familie Meier', description: null },
  { id: 'c', position: 3, name: 'Omas Baum', description: null },
]
// Two main criteria (Schmuck counts twice) and one bonus criterion
const criteria = [
  { id: 'c1', name: 'Wuchs', position: 1, weight: 1 },
  { id: 'c2', name: 'Schmuck', position: 2, weight: 2 },
  { id: 'x', name: 'Extras', position: 3, weight: 1, bonus: true },
]
const names = { anna: 'Anna', ben: 'Ben', cleo: 'Cleo', dora: 'Dora' }

type Rating = ResultsInput['ratings'][number]
/** A rating with the same stars in both main criteria, saved at 20:mm (UTC) */
const r = (participantId: string, treeId: string, stars: number, minute = 0, extra: Partial<Rating> = {}): Rating => ({
  participantId,
  treeId,
  values: { c1: stars, c2: stars },
  createdAt: `2026-12-20T20:${String(minute).padStart(2, '0')}:00.000Z`,
  updatedAt: `2026-12-20T20:${String(minute).padStart(2, '0')}:00.000Z`,
  ...extra,
})

const stats = (ratings: Rating[], t = trees) => {
  const input: ResultsInput = { trees: t, criteria, ratings }
  return computeStats(input, computeResults(input), names)
}
/** A title by key; `names` for guest titles, `trees` for tree titles */
const title = (s: ReturnType<typeof stats>, key: string) =>
  [...s.guestTitles, ...s.treeTitles].find((x) => x.key === key) as (Partial<Omit<GuestTitle, 'key'>> & Partial<Omit<TreeTitle, 'key'>> & { key: string }) | undefined

describe('computeStats – juror titles', () => {
  it('names the strictest and the most generous juror by their weighted mean, bonus left out', () => {
    const s = stats([
      r('anna', 'a', 2),
      r('anna', 'b', 3),
      // Ben's bonus stars must not make him more generous
      r('ben', 'a', 4, 0, { values: { c1: 4, c2: 4, x: 5 } }),
      r('ben', 'b', 4),
      // Weighted: (5 + 2·2) / 3 = 3 and (5 + 2·3) / 3 = 3,67
      r('cleo', 'a', 0, 0, { values: { c1: 5, c2: 2 } }),
      r('cleo', 'b', 0, 0, { values: { c1: 5, c2: 3 } }),
    ])
    expect(title(s, 'strictest')).toEqual({ key: 'strictest', title: 'Strengster Juror', names: ['Anna'], value: 2.5 })
    expect(title(s, 'generous')).toEqual({ key: 'generous', title: 'Großzügigster Juror', names: ['Ben'], value: 4 })
  })

  it('only counts guests with at least two complete ratings', () => {
    const s = stats([
      r('anna', 'a', 3),
      r('anna', 'b', 3),
      r('ben', 'a', 5),
      r('ben', 'b', 4),
      // One rating only, and one incomplete one: Cleo and Dora don't compete
      r('cleo', 'a', 1),
      r('dora', 'a', 1, 0, { values: { c1: 1 } }),
      r('dora', 'b', 1, 0, { values: { c1: 1 } }),
    ])
    expect(title(s, 'strictest')?.names).toEqual(['Anna'])
    expect(title(s, 'generous')?.names).toEqual(['Ben'])
  })

  it('shares a title on a tie, in name order', () => {
    const s = stats([
      r('ben', 'a', 2),
      r('ben', 'b', 2),
      r('anna', 'a', 2),
      r('anna', 'b', 2),
      r('cleo', 'a', 5),
      r('cleo', 'b', 4),
    ])
    expect(title(s, 'strictest')?.names).toEqual(['Anna', 'Ben'])
  })

  it('has no juror titles with fewer than two eligible guests or when all of them agree', () => {
    expect(title(stats([r('anna', 'a', 2), r('anna', 'b', 3)]), 'strictest')).toBeUndefined()
    const same = stats([r('anna', 'a', 3), r('anna', 'b', 3), r('ben', 'a', 3), r('ben', 'b', 3)])
    expect(title(same, 'strictest')).toBeUndefined()
    expect(title(same, 'generous')).toBeUndefined()
  })

  it('leaves out a guest whose name is unknown (removed meanwhile)', () => {
    const s = stats([r('anna', 'a', 2), r('anna', 'b', 2), r('ghost', 'a', 1), r('ghost', 'b', 1), r('ben', 'a', 4), r('ben', 'b', 4)])
    expect(title(s, 'strictest')?.names).toEqual(['Anna'])
  })
})

describe('computeStats – how close jurors are to the others', () => {
  it('compares each rating with the mean of the others, bonus left out', () => {
    const s = stats([
      // Anna's bonus stars must not move her
      r('anna', 'a', 3, 0, { values: { c1: 3, c2: 3, x: 5 } }),
      r('ben', 'a', 4),
      r('cleo', 'a', 1),
      r('anna', 'b', 4),
      r('ben', 'b', 4),
      r('cleo', 'b', 1),
    ])
    // Tree a: Anna |3 − 2,5| = 0,5, Ben |4 − 2| = 2, Cleo |1 − 3,5| = 2,5
    // Tree b: Anna |4 − 2,5| = 1,5, Ben |4 − 2,5| = 1,5, Cleo |1 − 4| = 3
    expect(title(s, 'accurate')).toEqual({ key: 'accurate', title: 'Treffsicherster Juror', names: ['Anna'], value: 1 })
    expect(title(s, 'contrary')).toEqual({ key: 'contrary', title: 'Eigenwilligster Juror', names: ['Cleo'], value: 2.75 })
  })

  it('counts being too high and too low alike, they never cancel out', () => {
    const s = stats([
      r('anna', 'a', 5),
      r('anna', 'b', 1),
      ...['ben', 'cleo', 'dora'].flatMap((id) => [r(id, 'a', 3), r(id, 'b', 3)]),
    ])
    expect(title(s, 'contrary')).toMatchObject({ names: ['Anna'], value: 2 })
    expect(title(s, 'accurate')?.names).toEqual(['Ben', 'Cleo', 'Dora'])
  })

  it('needs two trees that at least two others rated as well', () => {
    const s = stats([
      ...['anna', 'ben', 'cleo'].flatMap((id, i) => [r(id, 'a', 2 + i), r(id, 'b', 3)]),
      // Dora is far off on tree a, but only Anna rated tree c besides her
      r('dora', 'a', 5),
      r('dora', 'c', 5),
      r('anna', 'c', 1),
    ])
    expect(title(s, 'contrary')?.names).not.toContain('Dora')
    // Two guests are always equally far from each other: nobody to compare with
    const two = stats([r('anna', 'a', 1), r('anna', 'b', 2), r('ben', 'a', 5), r('ben', 'b', 4)])
    expect(title(two, 'accurate')).toBeUndefined()
    expect(title(two, 'contrary')).toBeUndefined()
  })

  it('has no such titles when all are equally close', () => {
    const s = stats(['anna', 'ben', 'cleo'].flatMap((id) => [r(id, 'a', 3), r(id, 'b', 4)]))
    expect(title(s, 'accurate')).toBeUndefined()
    expect(title(s, 'contrary')).toBeUndefined()
  })
})

describe('computeStats – thirstiest guest', () => {
  it('adds each guest’s highest beer and schnaps count (the counts are cumulative)', () => {
    const s = stats([
      r('anna', 'a', 3, 1, { beer: 1, schnaps: 0 }),
      r('anna', 'b', 3, 2, { beer: 3, schnaps: 1 }),
      r('ben', 'a', 3, 1, { beer: 2, schnaps: 3 }),
      r('ben', 'b', 3, 2, { beer: 1, schnaps: null }),
      r('cleo', 'a', 3, 1, { beer: 4 }),
    ])
    expect(title(s, 'thirstiest')).toEqual({ key: 'thirstiest', title: 'Durstigster Gast', names: ['Ben'], value: 5 })
  })

  it('is absent when nobody counted drinks or everyone stayed at zero', () => {
    expect(title(stats([r('anna', 'a', 3), r('ben', 'a', 3, 0, { beerName: 'Helles' })]), 'thirstiest')).toBeUndefined()
    expect(title(stats([r('anna', 'a', 3, 0, { beer: 0, schnaps: 0 })]), 'thirstiest')).toBeUndefined()
  })
})

describe('computeStats – tree titles', () => {
  it('finds the most discussed and the most unanimous tree by the spread of the guests’ scores', () => {
    const s = stats([
      r('anna', 'a', 1),
      r('ben', 'a', 5),
      r('anna', 'b', 4),
      r('ben', 'b', 4),
      r('anna', 'c', 2),
      r('ben', 'c', 4),
      // A single rating has no spread
      r('cleo', 'a', 3),
    ])
    expect(title(s, 'discussed')).toEqual({
      key: 'discussed',
      title: 'Am meisten diskutiert',
      trees: [{ position: 1, name: 'Familie Huber' }],
      value: 4,
    })
    expect(title(s, 'unanimous')).toEqual({
      key: 'unanimous',
      title: 'Einigster Baum',
      trees: [{ position: 2, name: 'Familie Meier' }],
      value: 0,
    })
  })

  it('needs two trees with at least two ratings and different spreads', () => {
    const one = stats([r('anna', 'a', 1), r('ben', 'a', 5), r('anna', 'b', 3)])
    expect(title(one, 'discussed')).toBeUndefined()
    expect(title(one, 'unanimous')).toBeUndefined()
    const even = stats([r('anna', 'a', 2), r('ben', 'a', 4), r('anna', 'b', 1), r('ben', 'b', 3)])
    expect(title(even, 'discussed')).toBeUndefined()
  })

})

describe('computeStats – charts', () => {
  it('counts every main-criterion star of the complete ratings', () => {
    const s = stats([
      r('anna', 'a', 0, 0, { values: { c1: 5, c2: 4, x: 1 } }),
      r('ben', 'a', 5),
      // incomplete: left out
      r('cleo', 'a', 0, 0, { values: { c1: 1 } }),
    ])
    expect(s.starDistribution).toEqual([
      { stars: 1, count: 0 },
      { stars: 2, count: 0 },
      { stars: 3, count: 0 },
      { stars: 4, count: 1 },
      { stars: 5, count: 3 },
    ])
  })

  it('averages each main criterion over all complete ratings, in criterion order', () => {
    const s = stats([r('anna', 'a', 0, 0, { values: { c1: 5, c2: 2 } }), r('ben', 'b', 0, 0, { values: { c1: 3, c2: 4 } })])
    expect(s.criterionAverages).toEqual([
      { id: 'c1', name: 'Wuchs', average: 4 },
      { id: 'c2', name: 'Schmuck', average: 3 },
    ])
  })

  it('gives the range of the guests’ scores per rated tree, by place, with the tree’s score as mean', () => {
    const s = stats([
      r('anna', 'a', 2),
      r('ben', 'a', 4),
      r('anna', 'b', 5, 0, { values: { c1: 5, c2: 5, x: 5 } }),
    ])
    expect(s.treeRanges).toEqual([
      { position: 2, name: 'Familie Meier', rank: 1, min: 5.5, max: 5.5, mean: 5.5 },
      { position: 1, name: 'Familie Huber', rank: 2, min: 2, max: 4, mean: 3 },
    ])
  })

  it('follows the group’s drinks over the evening from the save times, starting at zero', () => {
    const s = stats([
      r('anna', 'a', 3, 10, { beer: 1, schnaps: 0 }),
      r('ben', 'a', 3, 5),
      r('ben', 'b', 3, 20, { beer: 2, schnaps: 1 }),
      // A corrected, lower count keeps the peak – like the totals of the drinks summary
      r('anna', 'b', 3, 30, { beer: 0, schnaps: 0 }),
    ])
    const at = (m: number) => Date.parse(`2026-12-20T20:${String(m).padStart(2, '0')}:00.000Z`)
    expect(s.drinksTimeline).toEqual([
      { time: at(5), beer: 0, schnaps: 0 },
      { time: at(10), beer: 1, schnaps: 0 },
      { time: at(20), beer: 3, schnaps: 1 },
      { time: at(30), beer: 3, schnaps: 1 },
    ])
  })

  it('has no drinks timeline without drink counts or save times', () => {
    expect(stats([r('anna', 'a', 3, 1, { beerName: 'Helles' })]).drinksTimeline).toBeNull()
    expect(stats([{ participantId: 'anna', treeId: 'a', values: { c1: 3, c2: 3 }, beer: 2 }]).drinksTimeline).toBeNull()
  })

  it('is empty without ratings', () => {
    const s = stats([])
    expect(s.guestTitles).toEqual([])
    expect(s.treeTitles).toEqual([])
    expect(s.starDistribution.every((b) => b.count === 0)).toBe(true)
    expect(s.criterionAverages).toEqual([
      { id: 'c1', name: 'Wuchs', average: null },
      { id: 'c2', name: 'Schmuck', average: null },
    ])
    expect(s.treeRanges).toEqual([])
    expect(s.drinksTimeline).toBeNull()
    expect(s.ratingCount).toBe(0)
  })
})

it('has no title for the fastest guest or the beeriest tree (the owner dropped them)', () => {
  const s = stats([
    r('anna', 'a', 2, 0, { beer: 3 }),
    r('anna', 'b', 3, 5, { beer: 4 }),
    r('ben', 'a', 5, 1, { beer: 1 }),
    r('ben', 'b', 4, 6, { beer: 2 }),
  ])
  const keys = [...s.guestTitles, ...s.treeTitles].map((t) => t.key)
  expect(keys).not.toContain('fastest')
  expect(keys).not.toContain('beeriest')
  expect(keys).toEqual(expect.arrayContaining(['strictest', 'generous', 'thirstiest']))
})
