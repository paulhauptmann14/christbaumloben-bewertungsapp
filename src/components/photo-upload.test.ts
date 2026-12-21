import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { downscale } from '@/lib/photo/downscale'
import { UPLOAD_FAILED, uploadPhoto } from './photo-upload'

vi.mock('@/lib/photo/downscale', async (original) => ({ ...(await original<object>()), downscale: vi.fn() }))

const full = new Blob(['full'])
const small = new Blob(['small'])
const steps = (over = {}) => ({
  create: vi.fn(async () => ({ ok: true as const, path: 'p.jpg', token: 't', signedUrl: 'https://x/full', thumbUrl: 'https://x/thumb', ...over })),
  confirm: vi.fn(async () => ({ ok: true })),
})
const fetcher = vi.fn()

beforeEach(() => {
  vi.mocked(downscale).mockResolvedValue(small)
  fetcher.mockReset().mockResolvedValue({ ok: true })
  vi.stubGlobal('fetch', fetcher)
})
afterEach(() => vi.unstubAllGlobals())

it('uploads the photo and a small version of it, then confirms', async () => {
  const s = steps()
  expect(await uploadPhoto(full, s)).toBeNull()
  expect(fetcher.mock.calls.map(([url, init]) => [url, init.body]).sort()).toEqual([['https://x/full', full], ['https://x/thumb', small]])
  expect(s.confirm).toHaveBeenCalledWith('p.jpg')
})

it('does not mind when the small version fails – the lists then show the photo itself', async () => {
  fetcher.mockImplementation(async (url: string) => {
    if (url.endsWith('thumb')) throw new TypeError('Failed to fetch')
    return { ok: true }
  })
  expect(await uploadPhoto(full, steps())).toBeNull()
  vi.mocked(downscale).mockRejectedValue(new Error('no canvas'))
  expect(await uploadPhoto(full, steps())).toBeNull()
})

it('works without a URL for the small version', async () => {
  expect(await uploadPhoto(full, steps({ thumbUrl: undefined }))).toBeNull()
  expect(fetcher).toHaveBeenCalledTimes(1)
})

it('fails when the photo itself does not arrive', async () => {
  fetcher.mockImplementation(async (url: string) => ({ ok: url.endsWith('thumb') }))
  const s = steps()
  expect(await uploadPhoto(full, s)).toBe(UPLOAD_FAILED)
  expect(s.confirm).not.toHaveBeenCalled()
})
