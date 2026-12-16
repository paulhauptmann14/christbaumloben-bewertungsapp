import { describe, expect, it, vi } from 'vitest'
import type { Sb } from '@/db/supabase'
import { clearPhotoUrlCache, PHOTO_BUCKET } from './photos'
import { clearLogo, confirmLogo, createLogoUpload, downloadLogo, isLogoPath, roundLogoUrl } from './logo'

const ROUND = '11111111-1111-4111-8111-111111111111'
const OTHER = '33333333-3333-4333-8333-333333333333'
const FILE = '44444444-4444-4444-8444-444444444444'
const OLD = `${ROUND}/logo/55555555-5555-4555-8555-555555555555.png`
const NEW = `${ROUND}/logo/${FILE}.png`

/** Just enough of the Supabase client: the round's logo_path, and a recorder for every Storage and update call. */
function fakeSb({ logoPath = null as string | null, roundExists = true, objectExists = true, downloads = true } = {}) {
  const calls = { updated: [] as unknown[], removed: [] as string[][], signedUploads: [] as string[] }
  const bucket = {
    createSignedUploadUrl: vi.fn(async (path: string) => {
      calls.signedUploads.push(path)
      return { data: { path, token: 'tok', signedUrl: `https://x.supabase.co/upload/${path}?token=tok` }, error: null }
    }),
    remove: vi.fn(async (paths: string[]) => {
      calls.removed.push(paths)
      return { data: [], error: null }
    }),
    exists: vi.fn(async () => ({ data: objectExists, error: null })),
    download: vi.fn(async () =>
      downloads ? { data: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }), error: null } : { data: null, error: { message: 'gone' } },
    ),
  }
  const from = vi.fn((table: string) => {
    if (table !== 'round') throw new Error(`unexpected table ${table}`)
    const row = roundExists ? { id: ROUND, logo_path: logoPath } : null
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

describe('isLogoPath', () => {
  it('accepts only <round>/logo/<uuid>.png of this round', () => {
    expect(isLogoPath(ROUND, NEW)).toBe(true)
    for (const bad of [
      `${OTHER}/logo/${FILE}.png`,
      `${ROUND}/logo/${FILE}.jpg`,
      `${ROUND}/logo/../${OTHER}/logo/${FILE}.png`,
      `${ROUND}/logo/nested/${FILE}.png`,
      `${ROUND}/${OTHER}/${FILE}.png`,
      `${ROUND}/logo/`,
      `/${ROUND}/logo/${FILE}.png`,
      '',
      42,
      null,
    ]) {
      expect(isLogoPath(ROUND, bad as string)).toBe(false)
    }
  })
})

describe('createLogoUpload', () => {
  it('signs a PNG path below <round>/logo/ and returns path, token and URL', async () => {
    const { sb, calls } = fakeSb()
    const upload = await createLogoUpload(sb, ROUND)
    expect(upload.path).toMatch(new RegExp(`^${ROUND}/logo/[0-9a-f-]{36}\\.png$`))
    expect(upload).toMatchObject({ token: 'tok', signedUrl: expect.stringContaining('token=tok') })
    expect(calls.signedUploads).toEqual([upload.path])
  })
})

describe('confirmLogo', () => {
  it('rejects paths that are not this round\'s logo without touching anything', async () => {
    const { sb, calls } = fakeSb()
    for (const path of [`${OTHER}/logo/${FILE}.png`, `${ROUND}/logo/${FILE}.jpg`, `${ROUND}/logo/../x.png`, '']) {
      await expect(confirmLogo(sb, ROUND, path)).rejects.toThrow()
    }
    expect(calls.updated).toEqual([])
    expect(calls.removed).toEqual([])
  })

  it('rejects a path whose object was never uploaded', async () => {
    const { sb, calls } = fakeSb({ objectExists: false })
    await expect(confirmLogo(sb, ROUND, NEW)).rejects.toThrow()
    expect(calls.updated).toEqual([])
  })

  it('sets logo_path and deletes the old object', async () => {
    const { sb, calls } = fakeSb({ logoPath: OLD })
    await confirmLogo(sb, ROUND, NEW)
    expect(calls.updated).toEqual([{ logo_path: NEW }])
    expect(calls.removed).toEqual([[OLD]])
  })

  it('has nothing to delete without an old logo, and never deletes the new object', async () => {
    const first = fakeSb()
    await confirmLogo(first.sb, ROUND, NEW)
    expect(first.calls.removed).toEqual([])
    const same = fakeSb({ logoPath: NEW })
    await confirmLogo(same.sb, ROUND, NEW)
    expect(same.calls.removed).toEqual([])
  })

  it('fails for an unknown round', async () => {
    const { sb, calls } = fakeSb({ roundExists: false })
    await expect(confirmLogo(sb, ROUND, NEW)).rejects.toThrow()
    expect(calls.updated).toEqual([])
  })
})

describe('clearLogo', () => {
  it('unsets logo_path and deletes the object', async () => {
    const { sb, calls } = fakeSb({ logoPath: OLD })
    await clearLogo(sb, ROUND)
    expect(calls.updated).toEqual([{ logo_path: null }])
    expect(calls.removed).toEqual([[OLD]])
  })

  it('does nothing without a logo', async () => {
    const { sb, calls } = fakeSb()
    await clearLogo(sb, ROUND)
    expect(calls.updated).toEqual([])
    expect(calls.removed).toEqual([])
  })
})

describe('downloadLogo', () => {
  it('returns the bytes as a PNG data URL', async () => {
    const { sb } = fakeSb()
    expect(await downloadLogo(sb, NEW)).toBe('data:image/png;base64,AQID')
  })

  it('returns null instead of throwing when the download fails', async () => {
    const { sb } = fakeSb({ downloads: false })
    expect(await downloadLogo(sb, NEW)).toBeNull()
  })
})

describe('roundLogoUrl', () => {
  function signingSb(fail = false) {
    const createSignedUrls = vi.fn(async (paths: string[]) =>
      fail
        ? { data: null, error: { message: 'boom' } }
        : { data: paths.map((path) => ({ path, error: null, signedUrl: `https://x/sign/${path}` })), error: null },
    )
    return { sb: { storage: { from: () => ({ createSignedUrls }) } } as unknown as Sb, createSignedUrls }
  }

  it('is null without a logo and signs nothing', async () => {
    clearPhotoUrlCache()
    const { sb, createSignedUrls } = signingSb()
    expect(await roundLogoUrl(sb, { logoPath: null })).toBeNull()
    expect(createSignedUrls).not.toHaveBeenCalled()
  })

  it('signs the logo path', async () => {
    clearPhotoUrlCache()
    expect(await roundLogoUrl(signingSb().sb, { logoPath: NEW })).toBe(`https://x/sign/${NEW}`)
  })

  it('is null when signing fails', async () => {
    clearPhotoUrlCache()
    expect(await roundLogoUrl(signingSb(true).sb, { logoPath: NEW })).toBeNull()
  })
})
