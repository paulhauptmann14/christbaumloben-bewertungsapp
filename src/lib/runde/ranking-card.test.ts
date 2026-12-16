import { describe, expect, it } from 'vitest'
import {
  CARD_CHAR,
  CONTINUATION_ROWS,
  MAX_ROW_NAME,
  cardText,
  rankingCards,
  rankingImageCount,
  rankingImageFilename,
  rankingImageUrl,
} from './ranking-card'
import { computeResults, type ResultsInput } from './results'

const tree = (id: string, position: number, name = `Baum ${id}`) => ({
  id, position, name,
  description: null as string | null,
})
const criteria = [{ id: 'c1', name: 'Gesamt', position: 1, weight: 1 }]
const rate = (treeId: string, value: number, participantId = 'p1') => ({ participantId, treeId, values: { c1: value } })

function results(partial: Partial<ResultsInput>) {
  return computeResults({ trees: [], criteria, ratings: [], ...partial })
}

const meta = {
  roundName: 'Christbaumloben bei Paul',
  guestCount: 3,
  date: new Date('2026-11-11T20:00:00Z'),
}

describe('rankingCards', () => {
  it('puts the top three on the podium and the rest in rows, with scaled scores', () => {
    const r = results({
      trees: [tree('a', 1), tree('b', 2), tree('c', 3), tree('d', 4, 'Blaufichte')],
      ratings: [rate('a', 2), rate('b', 5), rate('c', 4), rate('d', 3)],
    })
    const card = rankingCards(r, 'five', meta)[0]
    expect(card.podium.map((w) => [w.rank, w.name, w.score])).toEqual([
      [1, 'Baum b', '5,0'],
      [2, 'Baum c', '4,0'],
      [3, 'Blaufichte', '3,0'],
    ])
    expect(card.rest.map((w) => [w.rank, w.name, w.score])).toEqual([[4, 'Baum a', '2,0']])
    expect(card.podium[0]).toMatchObject({ position: 2 })
    expect(card.maxLabel).toBe('von 5')
    expect(card.maxScore).toBe('5,0')
  })

  it('says "inkl. Zusatz" instead of the maximum when a tree earned bonus points', () => {
    const r = results({ trees: [tree('a', 1), tree('b', 2)], ratings: [rate('a', 4), rate('b', 5)] })
    r.trees[0] = { ...r.trees[0], bonus: 0.6, baseScore: 4.4 }
    expect(rankingCards(r, 'five', meta)[0].maxLabel).toBe('inkl. Zusatz')
  })

  it('formats title, date and footer', () => {
    const card = rankingCards(results({}), 'five', meta)[0]
    expect(card.title).toBe('Christbaumloben bei Paul')
    expect(card.date).toBe('11. November 2026')
    expect(card.footer).toBe('5-Sterne-Skala · 3 Gäste')
    expect(rankingCards(results({}), 'five', { ...meta, guestCount: 1 })[0].footer).toBe('5-Sterne-Skala · 1 Gast')
  })

  it('keeps unrated trees at the end', () => {
    const trees = Array.from({ length: 6 }, (_, i) => tree(`w${i}`, i + 1))
    const r = results({ trees, ratings: trees.slice(0, 4).map((w, i) => rate(w.id, 5 - i * 0.5)) })
    const card = rankingCards(r, 'five', meta)[0]
    expect(card.rest.map((w) => [w.name, w.rank, w.score])).toEqual([['Baum w3', 4, '3,5'], ['Baum w4', null, '–'], ['Baum w5', null, '–']])
  })

  it('never puts an unrated tree on the podium', () => {
    const trees = Array.from({ length: 12 }, (_, i) => tree(`w${i}`, i + 1))
    const r = results({ trees, ratings: [rate('w0', 5), rate('w1', 4)] })
    const card = rankingCards(r, 'five', meta)[0]
    expect(card.podium.map((w) => w.name)).toEqual(['Baum w0', 'Baum w1'])
    expect(card.rest[0]).toMatchObject({ name: 'Baum w2', rank: null, score: '–' })
  })

  it('lists trees nobody rated as rows, not on the podium', () => {
    const card = rankingCards(results({ trees: [tree('a', 1)] }), 'five', meta)[0]
    expect(card.podium).toEqual([])
    expect(card.rest.map((w) => [w.rank, w.score])).toEqual([[null, '–']])
  })

  it('handles a single tree', () => {
    const card = rankingCards(results({ trees: [tree('a', 1)], ratings: [rate('a', 4)] }), 'five', meta)[0]
    expect(card.podium).toHaveLength(1)
    expect(card.podium[0]).toMatchObject({ rank: 1, score: '4,0' })
    expect(card.maxLabel).toBe('von 5')
    expect(card.maxScore).toBe('5,0')
  })

  it('keeps equal rank numbers for ties', () => {
    const r = results({
      trees: [tree('a', 1), tree('b', 2), tree('c', 3), tree('d', 4)],
      ratings: [rate('a', 4), rate('b', 4), rate('c', 3), rate('d', 3)],
    })
    const card = rankingCards(r, 'five', meta)[0]
    expect(card.podium.map((w) => w.rank)).toEqual([1, 1, 3])
    expect(card.rest.map((w) => w.rank)).toEqual([3])
  })

  it('keeps tied ranks across images', () => {
    const trees = Array.from({ length: 12 }, (_, i) => tree(`w${i}`, i + 1))
    // 12 trees → rows 5 + 4: the last row of image 1 (list entry 8) ties with the first row of image 2
    const r = results({ trees, ratings: trees.map((w, i) => rate(w.id, i === 8 ? 5 - 7 * 0.25 : 5 - i * 0.25)) })
    const cards = rankingCards(r, 'five', meta)
    expect(cards).toHaveLength(2)
    expect(cards[0].rest.at(-1)?.rank).toBe(8)
    expect(cards[1].rest[0].rank).toBe(8)
  })

  it('shortens follow-up rows like rows on image 1', () => {
    const trees = Array.from({ length: 12 }, (_, i) => tree(`w${i}`, i + 1, i === 11 ? 'x'.repeat(80) : undefined))
    const r = results({ trees, ratings: trees.map((w, i) => rate(w.id, 5 - i * 0.25)) })
    const [first, second] = rankingCards(r, 'five', meta)
    expect(Array.from(second.rest.at(-1)!.name)).toHaveLength(MAX_ROW_NAME)
    expect(second.rest.at(-1)!.name.endsWith('…')).toBe(true)
    expect(first.rest.every((w) => w.name.length < MAX_ROW_NAME)).toBe(true)
  })

  it('truncates very long names and titles at a word boundary', () => {
    const long = 'Château de la Grande Réserve Vieilles Vignes Cuvée Prestige'
    const r = results({ trees: [tree('a', 1, long)], ratings: [rate('a', 4)] })
    const card = rankingCards(r, 'five', { ...meta, roundName: 'Großer Herbstabend bei Jürgen & Bärbel – Württemberger Lagen' })[0]
    expect(card.podium[0].name).toBe('Château de la Grande Réserve Vieilles…')
    expect(card.title).toBe('Großer Herbstabend bei Jürgen & Bärbel…')
  })

  it('cuts mid-word only when there is no break nearby', () => {
    const r = results({ trees: [tree('a', 1, 'Trockenbeerenauslesekabinettsweinbergslage')], ratings: [rate('a', 4)] })
    expect(rankingCards(r, 'five', meta)[0].podium[0].name).toBe('Trockenbeerenauslesekabinettsweinberg…')
  })

  it('gives each slot its own name budget', () => {
    const names = ['Château Mouton-Rothschild Pauillac Premier', 'Grauburgunder Spätlese vom Kaiserstuhl', 'Baum c']
    const trees = names.map((name, i) => tree(`w${i}`, i + 1, name)).concat(tree('d', 4))
    const r = results({ trees, ratings: trees.map((w, i) => rate(w.id, 5 - i * 0.5)) })
    const card = rankingCards(r, 'five', meta)[0]
    expect(card.layout).toBe('roomy')
    expect(card.podium[0].name).toBe('Château Mouton-Rothschild Pauillac…')
    expect(card.podium[1].name).toBe('Grauburgunder Spätlese…')
  })

  it('picks the layout by the number of rows', () => {
    const card = (count: number) => {
      const trees = Array.from({ length: count }, (_, i) => tree(`w${i}`, i + 1))
      return rankingCards(results({ trees, ratings: trees.map((w) => rate(w.id, 3)) }), 'five', meta)[0]
    }
    expect([1, 3, 4, 6, 7, 12].map((n) => card(n).layout)).toEqual(['stacked', 'stacked', 'roomy', 'roomy', 'compact', 'compact'])
  })

  it('leaves the taste description off the image', () => {
    const r = results({ trees: [{ ...tree('a', 1), description: 'Süß & fruchtig' }], ratings: [rate('a', 4)] })
    const card = rankingCards(r, 'five', meta)[0]
    expect(JSON.stringify(card)).not.toContain('fruchtig')
  })

  it('only keeps characters the bundled fonts can draw, so the renderer never fetches fonts', () => {
    const trees = [
      tree('a', 1, 'Graševina Kutjevo 🍷'),
      tree('b', 2, 'Саперави'),
      tree('c', 3, 'Łącko\nWino'),
    ]
    const r = results({ trees, ratings: trees.map((w, i) => rate(w.id, 5 - i)) })
    const card = rankingCards(r, 'five', { ...meta, roundName: 'Christbaumloben 🍷 bei Paul' })[0]
    expect(card.title).toBe('Christbaumloben bei Paul')
    expect(card.podium.map((w) => w.name)).toEqual(['Grasevina Kutjevo', 'Baum #2', 'Lacko Wino'])
    const texts = [card.title, card.date, card.footer, card.maxLabel, card.maxScore, ...card.podium.flatMap((w) => [w.name, w.score])]
    for (const text of texts) for (const c of text) expect(c, text).toMatch(CARD_CHAR)
  })

  it('falls back to a neutral title when nothing drawable is left', () => {
    expect(rankingCards(results({}), 'five', { ...meta, roundName: 'Вечер вина' })[0].title).toBe('Unser Christbaumloben')
  })
})

describe('rankingImageCount', () => {
  it('needs one image up to 10 trees and then grows with the tree count', () => {
    expect([0, 1, 10].map(rankingImageCount)).toEqual([1, 1, 1])
    expect([11, 24, 25, 40].map(rankingImageCount)).toEqual([2, 2, 3, 4])
  })
})

describe('rankingCards split', () => {
  const rated = (count: number) => {
    const trees = Array.from({ length: count }, (_, i) => tree(`w${i}`, i + 1))
    return results({ trees, ratings: trees.map((w, i) => rate(w.id, 5 - i * 0.05)) })
  }

  it('splits rows evenly', () => {
    const sizes = (count: number) => rankingCards(rated(count), 'five', meta).map((c) => c.rest.length)
    expect(sizes(10)).toEqual([7])
    expect(sizes(11)).toEqual([4, 4])
    expect(sizes(13)).toEqual([5, 5])
    expect(sizes(25)).toEqual([7, 8, 7])
  })

  it('labels follow-ups', () => {
    const cards = rankingCards(rated(25), 'five', meta)
    expect(cards.map((c) => c.rangeLabel)).toEqual([null, 'Bäume 11–18 von 25', 'Bäume 19–25 von 25'])
    expect(cards[1]).toMatchObject({ kind: 'rows', layout: 'compact', podium: [], page: 2, pageCount: 3 })
    expect(cards[0]).toMatchObject({ kind: 'podium', page: 1 })
  })

  it('keeps every tree when few or none are rated', () => {
    const partial = (count: number, ratedCount: number) => {
      const trees = Array.from({ length: count }, (_, i) => tree(`w${i}`, i + 1))
      return results({ trees, ratings: trees.slice(0, ratedCount).map((w) => rate(w.id, 4)) })
    }
    const total = (count: number, ratedCount: number) =>
      rankingCards(partial(count, ratedCount), 'five', meta).reduce((sum, c) => sum + c.podium.length + c.rest.length, 0)
    expect([total(10, 0), total(10, 2), total(10, 1), total(12, 2), total(25, 0)]).toEqual([10, 10, 10, 12, 25])
    expect(rankingCards(partial(10, 0), 'five', meta)).toHaveLength(1)
    expect(rankingCards(partial(10, 2), 'five', meta)).toHaveLength(1)
  })

  it('labels follow-ups by the trees actually shown before them', () => {
    const trees = Array.from({ length: 12 }, (_, i) => tree(`w${i}`, i + 1))
    const cards = rankingCards(results({ trees, ratings: trees.slice(0, 2).map((w) => rate(w.id, 4)) }), 'five', meta)
    expect(cards.map((c) => c.podium.length + c.rest.length)).toEqual([7, 5])
    expect(cards[1].rangeLabel).toBe('Bäume 8–12 von 12')
  })

  it('numbers the footer only with several images', () => {
    expect(rankingCards(rated(25), 'five', { ...meta, guestCount: 4 })[1].footer).toBe('Bild 2 von 3 · 5-Sterne-Skala · 4 Gäste')
    expect(rankingCards(rated(10), 'five', { ...meta, guestCount: 4 })[0].footer).toBe('5-Sterne-Skala · 4 Gäste')
  })

  it('matches the image count of the page, shows every tree once and never overfills a follow-up', () => {
    for (let count = 1; count <= 40; count++) {
      const trees = Array.from({ length: count }, (_, i) => tree(`w${i}`, i + 1))
      const ratedCounts = new Set([...Array.from({ length: Math.min(count, 5) + 1 }, (_, i) => i), count])
      for (const ratedCount of ratedCounts) {
        const r = results({ trees, ratings: trees.slice(0, ratedCount).map((w, i) => rate(w.id, 5 - i * 0.1)) })
        const cards = rankingCards(r, 'five', meta)
        const where = `${count} trees, ${ratedCount} rated`
        expect(cards.length, where).toBe(rankingImageCount(count))
        const shown = cards.flatMap((c) => [...c.podium, ...c.rest].map((w) => w.treeId))
        expect(shown.toSorted(), where).toEqual(trees.map((w) => w.id).toSorted())
        for (const card of cards.slice(1)) expect(card.rest.length, where).toBeLessThanOrEqual(CONTINUATION_ROWS)
      }
    }
  })
})

describe('rankingImageUrl', () => {
  it('keeps the plain address for image 1 and numbers the others', () => {
    expect(rankingImageUrl('8GXBW5', 1)).toBe('/runde/8GXBW5/ergebnis/image')
    expect(rankingImageUrl('8GXBW5', 2)).toBe('/runde/8GXBW5/ergebnis/image?bild=2')
    expect(rankingImageUrl('8GXBW5', 12)).toBe('/runde/8GXBW5/ergebnis/image?bild=12')
  })
})

describe('cardText', () => {
  it('keeps German text and typography untouched', () => {
    expect(cardText('Süße „Grüße“ – Spätlese 2019 · 12 € …')).toBe('Süße „Grüße“ – Spätlese 2019 · 12 € …')
  })

  it('composes decomposed umlauts instead of dropping them', () => {
    expect(cardText('Grüße'.normalize('NFD'))).toBe('Grüße')
  })
})

describe('rankingImageFilename', () => {
  it('builds an ASCII slug from the round name', () => {
    expect(rankingImageFilename('Christbaumloben bei Paul')).toBe('christbaumloben-bei-paul-ergebnis.png')
    expect(rankingImageFilename('Süße Grüße aus Öhringen – Straße')).toBe('suesse-gruesse-aus-oehringen-strasse-ergebnis.png')
    expect(rankingImageFilename('Château Côte  Rôtie!')).toBe('chateau-cote-rotie-ergebnis.png')
  })

  it('numbers the files only with several images', () => {
    expect(rankingImageFilename('Christbaumloben bei Paul', 2, 3)).toBe('christbaumloben-bei-paul-ergebnis-2.png')
    expect(rankingImageFilename('Christbaumloben bei Paul', 1, 1)).toBe('christbaumloben-bei-paul-ergebnis.png')
  })

  it('falls back when nothing usable is left', () => {
    expect(rankingImageFilename('')).toBe('christbaumloben-ergebnis.png')
    expect(rankingImageFilename('🍷 !!! 🍷')).toBe('christbaumloben-ergebnis.png')
  })

  it('keeps the slug short', () => {
    const name = rankingImageFilename('a'.repeat(30) + ' ' + 'b'.repeat(80))
    expect(name.length).toBeLessThanOrEqual(60 + '-ergebnis.png'.length)
    expect(name).not.toMatch(/--/)
  })
})

describe('rankingCards awards', () => {
  const multi = [
    { id: 'c1', name: 'Schmuck', position: 1, weight: 1 },
    { id: 'c2', name: 'Spitze', position: 2, weight: 1 },
    { id: 'c3', name: 'Gesamteindruck', position: 3, weight: 1 },
  ]
  const rateAll = (treeId: string, participantId: string, [a, b, c]: number[]) => ({
    participantId,
    treeId,
    values: { c1: a, c2: b, c3: c },
  })
  const ratings = (trees: string[]) =>
    trees.flatMap((id, i) => ['p1', 'p2'].map((p) => rateAll(id, p, i === 0 ? [5, 3, 5] : [3, 5, 4])))

  it('labels the podium "Schönster Baum" and lists the special awards under it', () => {
    const trees = [tree('a', 1, 'Nordmann'), tree('b', 2, 'Blaufichte')]
    const card = rankingCards(results({ trees, criteria: multi, ratings: ratings(['a', 'b']) }), 'five', meta)[0]
    expect(card.heading).toBe('Schönster Baum')
    expect(card.awards).toEqual([
      { title: 'Schönster Schmuck', names: 'Nordmann' },
      { title: 'Schönste Spitze', names: 'Blaufichte' },
    ])
  })

  it('names tied winners together and shortens them', () => {
    const trees = [tree('a', 1, 'Nordmann'), tree('b', 2, 'x'.repeat(60))]
    const rs = ['p1', 'p2'].flatMap((p) => ['a', 'b'].map((id) => rateAll(id, p, [4, 4, 4])))
    const card = rankingCards(results({ trees, criteria: multi, ratings: rs }), 'five', meta)[0]
    expect(card.awards[0].names.startsWith('Nordmann und ')).toBe(true)
    expect(Array.from(card.awards[0].names).length).toBeLessThanOrEqual(30)
  })

  it('leaves the awards off when the sheet is full and on follow-ups', () => {
    const trees = Array.from({ length: 12 }, (_, i) => tree(`w${i}`, i + 1))
    const rs = trees.flatMap((w, i) => ['p1', 'p2'].map((p) => rateAll(w.id, p, [5 - i * 0.25, 4, 4])))
    const cards = rankingCards(results({ trees, criteria: multi, ratings: rs }), 'five', meta)
    expect(cards.map((c) => c.awards)).toEqual([[], []])
    expect(cards[0].heading).toBe('Schönster Baum')
    expect(cards[1].heading).toBeNull()
  })

  it('has no heading and no awards without a podium', () => {
    const card = rankingCards(results({ trees: [tree('a', 1)] }), 'five', meta)[0]
    expect(card.heading).toBeNull()
    expect(card.awards).toEqual([])
  })

  it('keeps awards off the image when no tree has two ratings yet', () => {
    const trees = [tree('a', 1)]
    const card = rankingCards(results({ trees, criteria: multi, ratings: [rateAll('a', 'p1', [5, 5, 5])] }), 'five', meta)[0]
    expect(card.awards).toEqual([])
  })
})
