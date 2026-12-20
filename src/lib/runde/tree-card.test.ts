import { describe, expect, it } from 'vitest'
import { computeResults, type ResultsInput } from './results'
import { MAX_CARD_PRAISE, treeCard, treeCardFilename, treeCardUrl } from './tree-card'

const trees = [
  { id: 'a', position: 1, name: 'Familie Huber', description: null },
  { id: 'b', position: 2, name: 'Nordmann 🎄 am Brunnen', description: null },
  { id: 'c', position: 3, name: 'Omas Baum', description: null },
]
const criteria = [
  { id: 'c1', name: 'Nadeldichte', position: 1, weight: 1 },
  { id: 'c2', name: 'Gesamteindruck', position: 2, weight: 1 },
  { id: 'x', name: 'USPs & Easter Eggs', position: 3, weight: 1, bonus: true },
]
const rate = (participantId: string, treeId: string, c1: number, c2: number, x?: number) => ({
  participantId,
  treeId,
  values: (x === undefined ? { c1, c2 } : { c1, c2, x }) as Record<string, number>,
})
const results = (ratings: ResultsInput['ratings']) => computeResults({ trees, criteria, ratings })
const meta = { roundName: 'Christbaumloben bei Paul', date: new Date('2026-12-20T20:00:00Z') }

describe('treeCard', () => {
  const r = results([rate('p1', 'b', 5, 5, 3), rate('p2', 'b', 5, 4), rate('p1', 'a', 3, 3), rate('p2', 'a', 4, 4)])

  it('shows the tree with its place, score incl. bonus, ratings and its special awards', () => {
    const card = treeCard(r, 'five', { ...meta, position: 2, praise: [] })!
    expect(card).toMatchObject({
      title: 'Christbaumloben bei Paul',
      date: '20. Dezember 2026',
      position: 2,
      label: 'Baum #2',
      name: 'Nordmann am Brunnen',
      place: 'Platz 1',
      score: '4,9',
      scoreLabel: 'inkl. Zusatz',
      ratings: '2 Bewertungen',
      awards: ['Dichtestes Nadelkleid', 'Bestes Easter Egg'],
    })
  })

  it('says "von 5" without bonus points and has no awards for others', () => {
    const card = treeCard(r, 'five', { ...meta, position: 1, praise: [] })!
    expect(card).toMatchObject({ place: 'Platz 2', score: '3,5', scoreLabel: 'von 5', ratings: '2 Bewertungen', awards: [] })
  })

  it('marks a shared place and leaves an unrated tree without place and score', () => {
    const tied = results([rate('p1', 'a', 4, 4), rate('p1', 'b', 4, 4)])
    expect(treeCard(tied, 'five', { ...meta, position: 2, praise: [] })!.place).toBe('Platz 1 · gleichauf')
    expect(treeCard(tied, 'five', { ...meta, position: 3, praise: [] })).toMatchObject({
      place: null,
      score: '–',
      ratings: 'Noch keine Bewertung',
    })
  })

  it('is null for an unknown tree number', () => {
    expect(treeCard(r, 'five', { ...meta, position: 9, praise: [] })).toBeNull()
  })

  it('takes the first two praise texts that fit, cleaned for the image', () => {
    const long = 'Ein ganz wunderbarer Baum, '.repeat(8)
    const card = treeCard(r, 'five', { ...meta, position: 2, praise: ['  ', long, 'So schön! 🌟', 'Toller   Schmuck\nund Licht.', 'Dritter'] })!
    expect(card.praise).toEqual(['So schön!', 'Toller Schmuck und Licht.'])
  })

  it('cuts the shortest praise cleanly when none fits', () => {
    const card = treeCard(r, 'five', {
      ...meta,
      position: 2,
      praise: ['Wunderschön '.repeat(20), 'Herrlich, einfach herrlich. '.repeat(10)],
    })!
    expect(card.praise).toHaveLength(1)
    expect(Array.from(card.praise[0]).length).toBeLessThanOrEqual(MAX_CARD_PRAISE)
    expect(card.praise[0]).toMatch(/^Wunderschön.*…$/)
    expect(card.praise[0]).not.toMatch(/\s…$/)
  })

  it('falls back to the label for a name the image cannot draw and shortens long titles', () => {
    const odd = computeResults({ trees: [{ id: 'z', position: 1, name: '🎄🎄', description: null }], criteria, ratings: [] })
    const card = treeCard(odd, 'five', { roundName: 'x'.repeat(80), date: meta.date, position: 1, praise: [] })!
    expect(card.name).toBe('Baum #1')
    expect(Array.from(card.title).length).toBeLessThanOrEqual(48)
  })
})

describe('treeCardUrl and treeCardFilename', () => {
  it('address one tree by its number', () => {
    expect(treeCardUrl('8GXBW5', 3)).toBe('/runde/8GXBW5/ergebnis/baum/3/image')
  })

  it('name the file after the round and the tree', () => {
    expect(treeCardFilename('Christbaumloben bei Paul', 3)).toBe('christbaumloben-bei-paul-baum-3.png')
    expect(treeCardFilename('🎄', 1)).toBe('christbaumloben-baum-1.png')
  })
})
