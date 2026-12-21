import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Sb } from '@/db/supabase'
import { clearPhotoUrlCache, PHOTO_BUCKET, removePhotos, signedPhotoUrls, thumbPath } from './photos'

const ROUND = '11111111-1111-4111-8111-111111111111'
const TREE = '22222222-2222-4222-8222-222222222222'
const FILE = '44444444-4444-4444-8444-444444444444'
const OLD = `${ROUND}/${TREE}/55555555-5555-4555-8555-555555555555.jpg`
const NEW = `${ROUND}/${TREE}/${FILE}.jpg`

/** Just enough of the Supabase client: a recorder for the Storage calls. */
function fakeSb() {
  const calls = { removed: [] as string[][], signed: [] as { paths: string[]; expiresIn: number }[] }
  let signN = 0
  const bucket = {
    createSignedUrls: vi.fn(async (paths: string[], expiresIn: number) => {
      calls.signed.push({ paths, expiresIn })
      signN++
      return { data: paths.map((path) => ({ path, error: null, signedUrl: `https://x.supabase.co/sign/${path}?n=${signN}` })), error: null }
    }),
    remove: vi.fn(async (paths: string[]) => {
      calls.removed.push(paths)
      return { data: [], error: null }
    }),
  }
  const storage = { from: vi.fn((name: string) => (name === PHOTO_BUCKET ? bucket : Promise.reject(new Error('wrong bucket')))) }
  return { sb: { storage } as unknown as Sb, calls, bucket }
}

beforeEach(() => clearPhotoUrlCache())

describe('signedPhotoUrls', () => {
  const A = `${ROUND}/${TREE}/a.jpg`
  const B = `${ROUND}/${TREE}/b.jpg`

  it('signs all paths in one request for 3600 s and ignores empty ones and duplicates', async () => {
    const { sb, calls } = fakeSb()
    const urls = await signedPhotoUrls(sb, [A, B, A, ''], () => 0)
    expect(calls.signed).toEqual([{ paths: [A, B], expiresIn: 3600 }])
    expect(Object.keys(urls).sort()).toEqual([A, B])
  })

  it('does not sign anything for an empty list', async () => {
    const { sb, calls } = fakeSb()
    expect(await signedPhotoUrls(sb, [], () => 0)).toEqual({})
    expect(calls.signed).toEqual([])
  })

  it('signed url cache renews 10 min before expiry', async () => {
    const { sb, calls } = fakeSb()
    let now = 1_000_000
    const clock = () => now
    const first = await signedPhotoUrls(sb, [A], clock)

    // 2900 s later: 700 s left, still served from the cache – the same URL, so refreshes don't reload the image
    now += 2900 * 1000
    expect(await signedPhotoUrls(sb, [A], clock)).toEqual(first)
    expect(calls.signed).toHaveLength(1)

    // 3010 s after signing: 590 s left, renewed
    now += 110 * 1000
    const renewed = await signedPhotoUrls(sb, [A], clock)
    expect(calls.signed).toHaveLength(2)
    expect(renewed[A]).not.toBe(first[A])

    // and the renewed one is cached again
    await signedPhotoUrls(sb, [A], clock)
    expect(calls.signed).toHaveLength(2)
  })

  it('signs only what is missing or about to expire', async () => {
    const { sb, calls } = fakeSb()
    let now = 0
    await signedPhotoUrls(sb, [A], () => now)
    now = 3100 * 1000
    await signedPhotoUrls(sb, [A, B], () => now)
    expect(calls.signed[1].paths).toEqual([A, B])
    await signedPhotoUrls(sb, [A, B], () => now)
    expect(calls.signed).toHaveLength(2)
  })

  it('leaves a photo out instead of failing the page when signing fails', async () => {
    const { sb, bucket } = fakeSb()
    bucket.createSignedUrls.mockResolvedValueOnce({ data: null as never, error: { message: 'boom' } as never })
    expect(await signedPhotoUrls(sb, [A], () => 0)).toEqual({})
  })
})

describe('objects that do not exist', () => {
  it('are not asked for again on every refresh, but later on', async () => {
    const { sb, calls, bucket } = fakeSb()
    bucket.createSignedUrls.mockImplementation(async (paths: string[], expiresIn: number) => {
      calls.signed.push({ paths, expiresIn })
      return { data: paths.map((path) => ({ path, error: 'Either the object does not exist or you do not have access to it', signedUrl: '' })), error: null } as never
    })
    expect(await signedPhotoUrls(sb, [OLD], () => 0)).toEqual({})
    expect(await signedPhotoUrls(sb, [OLD], () => 5_000)).toEqual({})
    expect(calls.signed).toHaveLength(1)
    await signedPhotoUrls(sb, [OLD], () => 601_000)
    expect(calls.signed).toHaveLength(2)
  })
})

describe('removePhotos', () => {
  it('removes the objects and their thumbnails in one request', async () => {
    const { sb, calls } = fakeSb()
    await removePhotos(sb, [OLD, NEW])
    expect(calls.removed).toEqual([[OLD, thumbPath(OLD), NEW, thumbPath(NEW)]])
  })

  it('knows no thumbnail of a logo or of a thumbnail', async () => {
    const { sb, calls } = fakeSb()
    const logo = `${ROUND}/logo/${FILE}.png`
    await removePhotos(sb, [logo, thumbPath(NEW)!])
    expect(calls.removed).toEqual([[logo, thumbPath(NEW)]])
  })

  it('does nothing without paths and skips empty ones', async () => {
    const { sb, calls } = fakeSb()
    await removePhotos(sb, [])
    await removePhotos(sb, ['', null as unknown as string])
    expect(calls.removed).toEqual([])
  })

  it('forgets the cached URL of a removed photo', async () => {
    const { sb, calls } = fakeSb()
    await signedPhotoUrls(sb, [OLD], () => 0)
    await removePhotos(sb, [OLD])
    await signedPhotoUrls(sb, [OLD], () => 0)
    expect(calls.signed).toHaveLength(2)
  })
})
