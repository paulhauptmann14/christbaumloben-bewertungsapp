import { beforeEach, expect, it, vi } from 'vitest'
import { getRound } from '@/lib/data'
import { rankingImage } from './ranking-image'
import { GET } from './route'
import { loadResults } from '@/server/results-data'
import { downloadLogo } from '@/server/logo'

vi.mock('@/db/supabase', () => ({ getSupabase: () => ({}) }))
vi.mock('@/lib/data', () => ({ getRound: vi.fn() }))
vi.mock('@/server/participants', () => ({ countParticipants: vi.fn(async () => 3) }))
vi.mock('@/server/results-data', () => ({
  loadResults: vi.fn(async () => ({ trees: [], criteria: [] })),
}))
vi.mock('@/server/logo', () => ({ downloadLogo: vi.fn(async () => 'data:image/png;base64,AQID') }))
vi.mock('./ranking-image', () => ({
  rankingImage: vi.fn(async (_card: unknown, headers: Record<string, string>) => new Response('png', { headers })),
}))

// Rendered images are kept per process – a different name per test keeps the tests apart
let names = 0
const round = (status: string, name = `Christbaumloben ${++names}`, logoPath: string | null = null) => ({
  id: 't1',
  logoPath,
  code: '8GXBW5',
  name,
  status,
  scale: 'five',
  createdAt: new Date('2026-11-11T20:00:00Z'),
})

const request = (code = '8GXBW5', headers: HeadersInit = {}, query = '') =>
  GET(new Request(`http://localhost/runde/${code}/ergebnis/image${query}`, { headers }), { params: Promise.resolve({ code }) })

/** Results with `count` rated trees, best first */
const resultsOf = (count: number) => ({
  criteria: [],
  trees: Array.from({ length: count }, (_, i) => ({
    treeId: `w${i + 1}`,
    position: i + 1,
    label: `Baum #${i + 1}`,
    name: `Baum ${i + 1}`,
    score: 5 - i * 0.1,
    rank: i + 1,
    ratingCount: 3,
    criterionAverages: {},
    description: null,
  })),
})

beforeEach(() => {
  vi.mocked(getRound).mockReset()
  vi.mocked(rankingImage).mockClear()
  vi.mocked(loadResults).mockClear()
  vi.mocked(downloadLogo).mockClear()
})

it.each([
  ['unknown code', null],
  ['setup', round('setup')],
  ['active', round('active')],
])('never renders the ranking before the end (%s)', async (_case, found) => {
  vi.mocked(getRound).mockResolvedValue(found as never)
  const res = await request()
  expect(res.status).toBe(404)
  expect(res.headers.get('cache-control')).toBe('private, no-store')
  expect(rankingImage).not.toHaveBeenCalled()
})

it('renders the finished ranking with names revealed and a download name from the round name', async () => {
  vi.mocked(getRound).mockResolvedValue(round('finished', 'Christbaumloben bei Paul') as never)
  const res = await request()
  expect(res.status).toBe(200)
  expect(res.headers.get('content-type')).toBe('image/png')
  expect(await res.text()).toBe('png')
  expect(res.headers.get('content-disposition')).toBe('inline; filename="christbaumloben-bei-paul-ergebnis.png"')
  expect(vi.mocked(rankingImage).mock.calls[0][0]).toMatchObject({ title: 'Christbaumloben bei Paul', footer: '5-Sterne-Skala · 3 Gäste' })
})

it('answers a failed render without caching it', async () => {
  vi.mocked(getRound).mockResolvedValue(round('finished') as never)
  vi.mocked(rankingImage).mockRejectedValueOnce(new Error('ENOENT'))
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const res = await request()
  expect(res.status).toBe(500)
  expect(res.headers.get('cache-control')).toBe('private, no-store')
})

it('lets the browser keep the image, but only after asking whether it changed', async () => {
  vi.mocked(getRound).mockResolvedValue(round('finished') as never)
  const res = await request()
  // Trees can be edited and the round reopened after the end – never use a copy unasked
  expect(res.headers.get('cache-control')).toBe('private, no-cache')
  expect(res.headers.get('etag')).toMatch(/^"[\w-]+"$/)
})

it('answers an unchanged ranking with 304 and does not render it again', async () => {
  vi.mocked(getRound).mockResolvedValue(round('finished') as never)
  const etag = (await request()).headers.get('etag')!
  vi.mocked(rankingImage).mockClear()

  const res = await request('8GXBW5', { 'If-None-Match': `W/"other", ${etag}` })

  expect(res.status).toBe(304)
  expect(res.body).toBeNull()
  expect(res.headers.get('etag')).toBe(etag)
  expect(res.headers.get('cache-control')).toBe('private, no-cache')
  expect(rankingImage).not.toHaveBeenCalled()
})

it('renders once when many guests open the finished results at the same time', async () => {
  vi.mocked(getRound).mockResolvedValue(round('finished') as never)
  const responses = await Promise.all([request(), request(), request()])
  expect(responses.map((res) => res.status)).toEqual([200, 200, 200])
  expect(await Promise.all(responses.map((res) => res.text()))).toEqual(['png', 'png', 'png'])
  expect(rankingImage).toHaveBeenCalledOnce()
})

it('renders a new image as soon as the ranking changes', async () => {
  const { countParticipants } = await import('@/server/participants')
  vi.mocked(getRound).mockResolvedValue(round('finished') as never)
  const before = await request()
  vi.mocked(countParticipants).mockResolvedValueOnce(4)

  const after = await request('8GXBW5', { 'If-None-Match': before.headers.get('etag')! })

  expect(after.status).toBe(200)
  expect(after.headers.get('etag')).not.toBe(before.headers.get('etag'))
  expect(rankingImage).toHaveBeenCalledTimes(2)
})

it('tries again after a failed render', async () => {
  vi.mocked(getRound).mockResolvedValue(round('finished') as never)
  vi.mocked(rankingImage).mockRejectedValueOnce(new Error('ENOENT'))
  vi.spyOn(console, 'error').mockImplementation(() => {})
  expect((await request()).status).toBe(500)
  expect((await request()).status).toBe(200)
  expect(rankingImage).toHaveBeenCalledTimes(2)
})

it('serves image 2 with its own file name', async () => {
  vi.mocked(getRound).mockResolvedValue(round('finished', 'Christbaumloben bei Paul') as never)
  vi.mocked(loadResults).mockResolvedValue(resultsOf(13) as never)
  const first = await request('8GXBW5', {}, '?bild=1')
  const second = await request('8GXBW5', {}, '?bild=2')
  expect(second.status).toBe(200)
  expect(second.headers.get('content-disposition')).toMatch(/-ergebnis-2\.png"$/)
  expect(first.headers.get('content-disposition')).toMatch(/-ergebnis-1\.png"$/)
  expect(second.headers.get('etag')).not.toBe(first.headers.get('etag'))
  expect(vi.mocked(rankingImage).mock.calls[1][0]).toMatchObject({ kind: 'rows', page: 2, footer: expect.stringMatching(/^Bild 2 von 2 · /) })
})

it('keeps the old address for image 1', async () => {
  vi.mocked(getRound).mockResolvedValue(round('finished') as never)
  vi.mocked(loadResults).mockResolvedValue(resultsOf(13) as never)
  const plain = await request()
  const first = await request('8GXBW5', {}, '?bild=1')
  expect(plain.headers.get('etag')).toBe(first.headers.get('etag'))
})

it.each(['?bild=0', '?bild=01', '?bild=abc', '?bild=3', '?bild=', '?bild=1000'])(
  'answers unknown images (%s) with 404 without rendering',
  async (query) => {
    vi.mocked(getRound).mockResolvedValue(round('finished') as never)
    vi.mocked(loadResults).mockResolvedValue(resultsOf(13) as never)
    const res = await request('8GXBW5', {}, query)
    expect(res.status).toBe(404)
    expect(res.headers.get('cache-control')).toBe('private, no-store')
    expect(rankingImage).not.toHaveBeenCalled()
  },
)

it.each(['?bild=0', '?bild=01', '?bild=abc', '?bild=', '?bild=1000', '?bild=-1'])(
  'answers a malformed image number (%s) before loading the results',
  async (query) => {
    vi.mocked(getRound).mockResolvedValue(round('finished') as never)
    const res = await request('8GXBW5', {}, query)
    expect(res.status).toBe(404)
    expect(res.headers.get('cache-control')).toBe('private, no-store')
    expect(loadResults).not.toHaveBeenCalled()
  },
)

const LOGO = 't1/logo/44444444-4444-4444-8444-444444444444.png'

it('renders without a logo and downloads nothing when the round has none', async () => {
  vi.mocked(getRound).mockResolvedValue(round('finished') as never)
  expect((await request()).status).toBe(200)
  expect(downloadLogo).not.toHaveBeenCalled()
  expect(vi.mocked(rankingImage).mock.calls[0][2]).toBeNull()
})

it('puts the logo into the image and the logo path into the ETag', async () => {
  const name = 'Christbaumloben mit Logo'
  vi.mocked(getRound).mockResolvedValue(round('finished', name) as never)
  const plain = await request()
  vi.mocked(getRound).mockResolvedValue(round('finished', name, LOGO) as never)
  const withLogo = await request()
  expect(withLogo.status).toBe(200)
  expect(downloadLogo).toHaveBeenCalledWith({}, LOGO)
  expect(vi.mocked(rankingImage).mock.calls[1][2]).toBe('data:image/png;base64,AQID')
  expect(withLogo.headers.get('etag')).not.toBe(plain.headers.get('etag'))

  // A new logo (new path) is a new image, the same logo is answered with 304 without any download
  vi.mocked(getRound).mockResolvedValue(round('finished', name, LOGO.replace('44444444', '55555555')) as never)
  const replaced = await request('8GXBW5', { 'If-None-Match': withLogo.headers.get('etag')! })
  expect(replaced.status).toBe(200)
  expect(replaced.headers.get('etag')).not.toBe(withLogo.headers.get('etag'))
  vi.mocked(getRound).mockResolvedValue(round('finished', name, LOGO) as never)
  vi.mocked(downloadLogo).mockClear()
  expect((await request('8GXBW5', { 'If-None-Match': withLogo.headers.get('etag')! })).status).toBe(304)
  expect(downloadLogo).not.toHaveBeenCalled()
})

it('still makes the image when the logo cannot be downloaded, and does not pass that off as the logo version', async () => {
  const name = 'Christbaumloben Logo kaputt'
  vi.mocked(getRound).mockResolvedValue(round('finished', name, LOGO) as never)
  vi.mocked(downloadLogo).mockResolvedValueOnce(null)
  const broken = await request()
  expect(broken.status).toBe(200)
  expect(vi.mocked(rankingImage).mock.calls[0][2]).toBeNull()

  // Next time the logo is there again: a fresh render (the degraded one was not kept), with the logo's own ETag
  const healthy = await request('8GXBW5', { 'If-None-Match': broken.headers.get('etag')! })
  expect(healthy.status).toBe(200)
  expect(rankingImage).toHaveBeenCalledTimes(2)
  expect(vi.mocked(rankingImage).mock.calls[1][2]).toBe('data:image/png;base64,AQID')
  expect(healthy.headers.get('etag')).not.toBe(broken.headers.get('etag'))
})
