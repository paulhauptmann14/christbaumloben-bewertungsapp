import { expect, it } from 'vitest'
import type { RankingCard, RankingCardTree } from '@/lib/runde/ranking-card'
import { rankingImage, rowHeight } from './ranking-image'

const trees = (count: number) =>
  Array.from({ length: count }, (_, i): RankingCardTree => ({ treeId: `w${i}`, position: i + 1, rank: i + 1, name: `Baum ${i}`, score: '4,0' }))

const card = (podium: number, rest: number, kind: RankingCard['kind'] = 'podium') =>
  ({ kind, layout: 'compact', podium: trees(podium), rest: trees(rest) }) as RankingCard

it('uses the layout row height while the podium leaves room', () => {
  expect(rowHeight(card(3, 7))).toBe(64)
  expect(rowHeight(card(1, 9))).toBe(64)
  expect(rowHeight(card(0, 10))).toBe(64)
  expect(rowHeight(card(0, 14, 'rows'))).toBe(64)
  expect(rowHeight({ ...card(3, 2), layout: 'roomy' })).toBe(80)
})

it('packs eight rows below a podium with runners-up into the height of seven', () => {
  // Two rated trees: winner + runner-up, then eight rows – else a two-line title runs into the date
  expect(rowHeight(card(2, 8))).toBe(56)
  expect(8 * rowHeight(card(2, 8))).toBe(7 * rowHeight(card(3, 7)))
})

// Real render (fonts from assets/): the logo changes the picture, and only when it is given
const LOGO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
const fullCard = { ...card(3, 7), title: 'Christbaumloben', date: '16. Dezember 2026', footer: 'f', heading: 'Schönster Baum', awards: [], maxLabel: 'von 5', maxScore: '5,0', rangeLabel: '' } as RankingCard
const png = async (logo?: string | null) => Buffer.from(await (await rankingImage(fullCard, {}, logo)).arrayBuffer())

it('draws the logo only when one is given', async () => {
  const [plain, none, withLogo] = await Promise.all([png(), png(null), png(LOGO)])
  expect(none.equals(plain)).toBe(true)
  expect(withLogo.equals(plain)).toBe(false)
}, 30_000)
