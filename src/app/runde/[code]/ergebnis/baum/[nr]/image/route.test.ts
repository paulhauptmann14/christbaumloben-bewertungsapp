import { beforeEach, expect, it, vi } from 'vitest'
import { getRound } from '@/lib/data'
import { downloadLogo } from '@/server/logo'
import { listTreePraise, loadResults } from '@/server/results-data'
import { downloadPhotoDataUrl, titlePhotoPath } from '@/server/tree-photos'
import { GET } from './route'
import { treeCardImage } from './tree-card-image'

vi.mock('@/db/supabase', () => ({ getSupabase: () => ({}) }))
vi.mock('@/lib/data', () => ({ getRound: vi.fn() }))
vi.mock('@/server/results-data', () => ({ loadResults: vi.fn(), listTreePraise: vi.fn() }))
vi.mock('@/server/logo', () => ({ downloadLogo: vi.fn(async () => 'data:image/png;base64,AQID') }))
vi.mock('@/server/tree-photos', () => ({
  titlePhotoPath: vi.fn(async () => 'r1/t2/photo.jpg'),
  downloadPhotoDataUrl: vi.fn(async () => 'data:image/jpeg;base64,BAUG'),
}))
vi.mock('./tree-card-image', () => ({ treeCardImage: vi.fn(async () => new Response('png')) }))

// Rendered images are kept per process – a different round name per test keeps the tests apart
let names = 0
const round = (status: string, logoPath: string | null = null) => ({
  id: 'r1',
  code: '8GXBW5',
  name: `Christbaumloben ${++names}`,
  status,
  scale: 'five',
  logoPath,
  createdAt: new Date('2026-12-20T20:00:00Z'),
})

const results = {
  criteria: [],
  hasBonus: false,
  trees: [
    { treeId: 't2', position: 2, label: 'Baum #2', name: 'Nordmann', score: 4.5, baseScore: null, bonus: null, rank: 1, ratingCount: 2, criterionAverages: {}, description: null },
    { treeId: 't1', position: 1, label: 'Baum #1', name: 'Fichte', score: 3, baseScore: null, bonus: null, rank: 2, ratingCount: 2, criterionAverages: {}, description: null },
  ],
}

const request = (nr: string, headers: HeadersInit = {}) =>
  GET(new Request(`http://localhost/runde/8GXBW5/ergebnis/baum/${nr}/image`, { headers }), {
    params: Promise.resolve({ code: '8GXBW5', nr }),
  })

beforeEach(() => {
  vi.mocked(getRound).mockReset()
  vi.mocked(treeCardImage).mockClear()
  vi.mocked(downloadPhotoDataUrl).mockClear()
  vi.mocked(titlePhotoPath).mockClear()
  vi.mocked(downloadLogo).mockClear()
  vi.mocked(loadResults).mockResolvedValue(results as never)
  vi.mocked(listTreePraise).mockResolvedValue({ t2: ['Was für ein Baum!'], t1: ['Nicht von Baum 2'] })
})

it.each([
  ['unknown code', null],
  ['setup', round('setup')],
  ['active', round('active')],
])('never renders a Steckbrief before the end (%s)', async (_case, found) => {
  vi.mocked(getRound).mockResolvedValue(found as never)
  const res = await request('1')
  expect(res.status).toBe(404)
  expect(res.headers.get('cache-control')).toBe('private, no-store')
  expect(treeCardImage).not.toHaveBeenCalled()
})

it.each(['0', '01', 'abc', '1000', '9'])('answers 404 for a tree number that is malformed or unknown (%s)', async (nr) => {
  vi.mocked(getRound).mockResolvedValue(round('finished') as never)
  expect((await request(nr)).status).toBe(404)
  expect(treeCardImage).not.toHaveBeenCalled()
})

it('renders the tree with its title photo and only its own praise', async () => {
  vi.mocked(getRound).mockResolvedValue(round('finished') as never)
  const res = await request('2')
  expect(res.status).toBe(200)
  expect(res.headers.get('content-type')).toBe('image/png')
  expect(res.headers.get('cache-control')).toBe('private, no-cache')
  expect(res.headers.get('content-disposition')).toMatch(/^inline; filename="christbaumloben-\d+-baum-2\.png"$/)
  expect(titlePhotoPath).toHaveBeenCalledWith({}, 'r1', 't2')
  const [card, logo, photo] = vi.mocked(treeCardImage).mock.calls[0]
  expect(card).toMatchObject({ label: 'Baum #2', name: 'Nordmann', place: 'Platz 1', score: '4,5', praise: ['Was für ein Baum!'] })
  expect(logo).toBeNull()
  expect(photo).toBe('data:image/jpeg;base64,BAUG')
})

it('answers 304 for an unchanged Steckbrief without rendering again', async () => {
  vi.mocked(getRound).mockResolvedValue(round('finished') as never)
  const first = await request('2')
  const etag = first.headers.get('etag')!
  expect(etag).toBeTruthy()
  vi.mocked(treeCardImage).mockClear()
  const second = await request('2', { 'If-None-Match': etag })
  expect(second.status).toBe(304)
  expect(treeCardImage).not.toHaveBeenCalled()
})

it('makes the image without a photo that could not be loaded, and does not label it as complete', async () => {
  vi.mocked(getRound).mockResolvedValue(round('finished', 'r1/logo/x.png') as never)
  vi.mocked(downloadPhotoDataUrl).mockResolvedValueOnce(null)
  const res = await request('2')
  expect(res.status).toBe(200)
  expect(res.headers.get('etag')).toBeNull()
  const [, logo, photo] = vi.mocked(treeCardImage).mock.calls[0]
  expect(logo).toBe('data:image/png;base64,AQID')
  expect(photo).toBeNull()
})

it('makes the image without a photo when the tree has none', async () => {
  vi.mocked(getRound).mockResolvedValue(round('finished') as never)
  vi.mocked(titlePhotoPath).mockResolvedValueOnce(null)
  await request('1')
  expect(downloadPhotoDataUrl).not.toHaveBeenCalled()
  expect(vi.mocked(treeCardImage).mock.calls[0][2]).toBeNull()
})
