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

/** Rows (y) from `from` to `to` that carry dark ink in the text column */
async function inkRuns(buf: Buffer, from: number, to: number) {
  const { default: sharp } = await import('sharp')
  const { data, info } = await sharp(buf).removeAlpha().greyscale().raw().toBuffer({ resolveWithObject: true })
  const runs: [number, number][] = []
  for (let y = from; y < to; y++) {
    let ink = false
    for (let x = 80; x < 800 && !ink; x++) ink = data[y * info.width + x] < 160
    if (!ink) continue
    const last = runs.at(-1)
    if (last && last[1] === y - 1) last[1] = y
    else runs.push([y, y])
  }
  return runs
}

it('keeps the date clear of a two-line title, even on the fullest first image (stacked podium, five awards)', async () => {
  const awards = ['Dichtestes Nadelkleid', 'Hellster Glanz', 'Schönster Schmuck', 'Beste Form', 'Perfekt im Raum'].map((title) => ({ title, names: 'Familie Huber' }))
  const full = { ...fullCard, layout: 'stacked', rest: [], title: 'E2E HB-Club Weihnachtsfeier', date: '20. Dezember 2026', footer: '5-Sterne-Skala · 2 Gäste', maxLabel: 'inkl. Zusatz', maxScore: '5,4', awards } as RankingCard
  const buf = Buffer.from(await (await rankingImage(full, {})).arrayBuffer())
  // Header, two title lines, the date: the date's run starts at least 12 px below the title's last line
  const runs = await inkRuns(buf, 120, 360)
  const [, line2, date] = runs
  expect(runs.length).toBeGreaterThanOrEqual(3)
  expect(date[0] - line2[1]).toBeGreaterThanOrEqual(12)
  // The footer still shows above the bottom padding
  expect((await inkRuns(buf, 1180, 1300)).length).toBeGreaterThan(0)
}, 30_000)
