import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import type { TreeCard } from '@/lib/runde/tree-card'
import { treeCardImage } from './tree-card-image'

const card: TreeCard = {
  title: 'Christbaumloben bei Paul',
  date: '20. Dezember 2026',
  position: 2,
  label: 'Baum #2',
  name: 'Nordmann am Brunnen',
  place: 'Platz 1',
  score: '4,9',
  scoreLabel: 'inkl. Zusatz',
  maxScore: '5,0',
  ratings: '2 Bewertungen',
  awards: ['Dichtestes Nadelkleid', 'Bestes Easter Egg'],
  praise: ['So ein schöner Wuchs!', 'Der Schmuck passt perfekt, und das Licht erst – ein Traumbaum für die ganze Familie.'],
}
const PHOTO = `data:image/jpeg;base64,${readFileSync(join(process.cwd(), 'e2e/fixtures/baum.jpg')).toString('base64')}`

// Real render with the bundled fonts: a 1080×1350 PNG, and the photo changes the picture
it('renders a 4:5 PNG, with the title photo when there is one', async () => {
  const png = async (photo: string | null) => Buffer.from(await (await treeCardImage(card, null, photo)).arrayBuffer())
  const [plain, withPhoto] = await Promise.all([png(null), png(PHOTO)])
  expect(plain.subarray(1, 4).toString()).toBe('PNG')
  expect(plain.readUInt32BE(16)).toBe(1080)
  expect(plain.readUInt32BE(20)).toBe(1350)
  expect(withPhoto.equals(plain)).toBe(false)
}, 30_000)
