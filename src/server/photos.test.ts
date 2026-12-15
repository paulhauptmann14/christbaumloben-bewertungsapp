import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Sb } from '@/db/supabase'
import {
  clearPhotoUrlCache,
  confirmPhoto,
  createPhotoUpload,
  PHOTO_BUCKET,
  removePhotos,
  signedPhotoUrls,
} from './photos'

const ROUND = '11111111-1111-4111-8111-111111111111'
const TREE = '22222222-2222-4222-8222-222222222222'
const OTHER = '33333333-3333-4333-8333-333333333333'
const FILE = '44444444-4444-4444-8444-444444444444'
const OLD = `${ROUND}/${TREE}/55555555-5555-4555-8555-555555555555.jpg`
const NEW = `${ROUND}/${TREE}/${FILE}.jpg`

/** Just enough of the Supabase client: the tree row, and a recorder for every Storage and update call. */
function fakeSb({ photoPath = null as string | null, treeExists = true, objectExists = true } = {}) {
  const calls = { updated: [] as unknown[], removed: [] as string[][], signedUploads: [] as string[], signed: [] as { paths: string[]; expiresIn: number }[] }
  let signN = 0
  const bucket = {
    createSignedUploadUrl: vi.fn(async (path: string) => {
      calls.signedUploads.push(path)
      return { data: { path, token: 'tok', signedUrl: `https://x.supabase.co/storage/v1/object/upload/sign/${PHOTO_BUCKET}/${path}?token=tok` }, error: null }
    }),
    createSignedUrls: vi.fn(async (paths: string[], expiresIn: number) => {
      calls.signed.push({ paths, expiresIn })
      signN++
      return { data: paths.map((path) => ({ path, error: null, signedUrl: `https://x.supabase.co/sign/${path}?n=${signN}` })), error: null }
    }),
    remove: vi.fn(async (paths: string[]) => {
      calls.removed.push(paths)
      return { data: [], error: null }
    }),
    exists: vi.fn(async () => ({ data: objectExists, error: null })),
  }
  const from = vi.fn((table: string) => {
    if (table !== 'tree') throw new Error(`unexpected table ${table}`)
    const row = treeExists ? { id: TREE, round_id: ROUND, position: 1, name: 'A', species: null, height_cm: null, description: null, photo_path: photoPath } : null
    const select = { eq: () => select, maybeSingle: async () => ({ data: row, error: null }) }
    return {
      select: () => select,
      update: (values: unknown) => {
        calls.updated.push(values)
        const q = { eq: () => q, then: (r: (v: unknown) => void) => r({ error: null }) }
        return q
      },
    }
  })
  const storage = { from: vi.fn((name: string) => (name === PHOTO_BUCKET ? bucket : Promise.reject(new Error('wrong bucket')))) }
  return { sb: { from, storage } as unknown as Sb, calls, bucket }
}

beforeEach(() => clearPhotoUrlCache())

describe('createPhotoUpload', () => {
  it('signs a path below round and tree and returns path, token and URL', async () => {
    const { sb, calls } = fakeSb()
    const upload = await createPhotoUpload(sb, ROUND, TREE)
    expect(upload.path).toMatch(new RegExp(`^${ROUND}/${TREE}/[0-9a-f-]{36}\\.jpg$`))
    expect(upload).toMatchObject({ token: 'tok', signedUrl: expect.stringContaining('token=tok') })
    expect(calls.signedUploads).toEqual([upload.path])
  })

  it('refuses a tree of another round without signing anything', async () => {
    const { sb, calls } = fakeSb({ treeExists: false })
    await expect(createPhotoUpload(sb, ROUND, TREE)).rejects.toThrow()
    expect(calls.signedUploads).toEqual([])
  })
})

describe('confirmPhoto', () => {
  it('rejects path outside round/tree prefix', async () => {
    const { sb, calls } = fakeSb()
    const bad = [
      `${OTHER}/${TREE}/${FILE}.jpg`, // another round
      `${ROUND}/${OTHER}/${FILE}.jpg`, // another tree
      `${ROUND}/${TREE}/../${OTHER}/${FILE}.jpg`, // traversal
      `${ROUND}/${TREE}/${FILE}.png`, // not what we signed
      `${ROUND}/${TREE}/nested/${FILE}.jpg`,
      `${ROUND}/${TREE}/`,
      `/${ROUND}/${TREE}/${FILE}.jpg`,
      '',
    ]
    for (const path of bad) await expect(confirmPhoto(sb, ROUND, TREE, path)).rejects.toThrow()
    expect(calls.updated).toEqual([])
    expect(calls.removed).toEqual([])
  })

  it('rejects a path whose object was never uploaded', async () => {
    const { sb, calls } = fakeSb({ objectExists: false })
    await expect(confirmPhoto(sb, ROUND, TREE, NEW)).rejects.toThrow()
    expect(calls.updated).toEqual([])
  })

  it('sets photo_path and deletes the old object', async () => {
    const { sb, calls } = fakeSb({ photoPath: OLD })
    await confirmPhoto(sb, ROUND, TREE, NEW)
    expect(calls.updated).toEqual([{ photo_path: NEW }])
    expect(calls.removed).toEqual([[OLD]])
  })

  it('has nothing to delete for a tree without a photo, and never deletes the new object', async () => {
    const first = fakeSb({ photoPath: null })
    await confirmPhoto(first.sb, ROUND, TREE, NEW)
    expect(first.calls.removed).toEqual([])
    const same = fakeSb({ photoPath: NEW })
    await confirmPhoto(same.sb, ROUND, TREE, NEW)
    expect(same.calls.removed).toEqual([])
  })
})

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

describe('removePhotos', () => {
  it('removes the objects in one request', async () => {
    const { sb, calls } = fakeSb()
    await removePhotos(sb, [OLD, NEW])
    expect(calls.removed).toEqual([[OLD, NEW]])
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
