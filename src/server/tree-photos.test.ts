import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Sb } from '@/db/supabase'
import { LIMITS } from '@/lib/limits'
import { clearPhotoUrlCache, PHOTO_BUCKET, thumbPath } from './photos'
import { PhotoLimitError, RoundFinishedError, StructureLockedError } from './structure'
import {
  addTreePhoto,
  createPhotoUpload,
  deleteTreePhoto,
  downloadPhotoDataUrl,
  photoGalleries,
  titlePhotoPath,
  titlePhotoUrls,
  titleThumbUrls,
  treePhotoPaths,
} from './tree-photos'
import { deleteTree } from './trees'
import { removeParticipant } from './participants'

const ROUND = '11111111-1111-4111-8111-111111111111'
const OTHER_ROUND = '99999999-9999-4999-8999-999999999999'
const TREE = '22222222-2222-4222-8222-222222222222'
const TREE_B = '33333333-3333-4333-8333-333333333333'
const ANNA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const BEN = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const file = (n: number) => `0000000${n}-0000-4000-8000-000000000000.jpg`
const NEW = `${ROUND}/${TREE}/${file(9)}`
/** Photos are always removed together with their small versions */
const withThumbs = (paths: string[]) => paths.flatMap((path) => [path, thumbPath(path)])

type Row = Record<string, unknown>
type PhotoRow = { id: string; round_id: string; tree_id: string; participant_id: string | null; path: string; created_at: string }

const photo = (n: number, over: Partial<PhotoRow> = {}): PhotoRow => ({
  id: `photo-${n}`,
  round_id: ROUND,
  tree_id: TREE,
  participant_id: null,
  path: `${ROUND}/${TREE}/${file(n)}`,
  created_at: `2026-12-20T18:0${n}:00Z`,
  ...over,
})

/**
 * Just enough of the Supabase client, in memory: the tables tree, tree_photo and participant with eq
 * filters, order, select (also count/head), delete; rpc add_tree_photo/delete_tree; the Storage bucket.
 */
function fakeSb({
  photos = [] as PhotoRow[],
  trees = [{ id: TREE, round_id: ROUND }, { id: TREE_B, round_id: ROUND }] as Row[],
  participants = [{ id: ANNA, round_id: ROUND }, { id: BEN, round_id: ROUND }] as Row[],
  objectExists = true,
  rpcError = null as string | null,
  removeFails = false,
  downloadFails = false,
  noThumbs = false,
} = {}) {
  const db: Record<string, Row[]> = {
    tree: trees.map((t) => ({ position: 1, name: 'A', species: null, height_cm: null, description: null, photo_path: null, ...t })),
    tree_photo: [...photos],
    participant: [...participants],
  }
  const calls = { rpc: [] as [string, Row][], removed: [] as string[][], signedUploads: [] as string[], signed: [] as string[][] }

  const from = vi.fn((name: string) => {
    if (!(name in db)) throw new Error(`unexpected table ${name}`)
    const filters: [string, unknown][] = []
    const orders: string[] = []
    let op: 'select' | 'delete' = 'select'
    let count = false
    const matching = () => db[name].filter((row) => filters.every(([col, value]) => row[col] === value))
    const run = () => {
      const found = matching()
      if (op === 'delete') db[name] = db[name].filter((row) => !found.includes(row))
      const sorted = [...found].sort((a, b) => {
        for (const col of orders) {
          const cmp = String(a[col]).localeCompare(String(b[col]))
          if (cmp !== 0) return cmp
        }
        return 0
      })
      return count ? { data: null, count: found.length, error: null } : { data: sorted, error: null }
    }
    const q = {
      select: (_cols?: string, opts?: { count?: string; head?: boolean }) => {
        if (opts?.count) count = true
        return q
      },
      delete: () => {
        op = 'delete'
        return q
      },
      eq: (col: string, value: unknown) => {
        filters.push([col, value])
        return q
      },
      order: (col: string) => {
        orders.push(col)
        return q
      },
      maybeSingle: async () => ({ data: run().data?.[0] ?? null, error: null }),
      then: (resolve: (v: unknown) => void) => resolve(run()),
    }
    return q
  })

  const rpc = vi.fn(async (fn: string, args: Row) => {
    calls.rpc.push([fn, args])
    if (rpcError) return { data: null, error: { message: rpcError } }
    if (fn === 'add_tree_photo') return { data: 'new-photo-id', error: null }
    if (fn === 'delete_tree') {
      db.tree = db.tree.filter((t) => !(t.id === args.p_tree_id && t.round_id === args.p_round_id))
      db.tree_photo = db.tree_photo.filter((p) => p.tree_id !== args.p_tree_id)
      return { data: null, error: null }
    }
    throw new Error(`unexpected rpc ${fn}`)
  })

  const bucket = {
    createSignedUploadUrl: vi.fn(async (path: string) => {
      calls.signedUploads.push(path)
      return { data: { path, token: 'tok', signedUrl: `https://x.supabase.co/upload/${path}?token=tok` }, error: null }
    }),
    exists: vi.fn(async () => ({ data: objectExists, error: null })),
    download: vi.fn(async (path: string) =>
      downloadFails ? { data: null, error: { message: 'storage down' } } : { data: new Blob([new Uint8Array([1, 2, 3])]), error: null, path },
    ),
    remove: vi.fn(async (paths: string[]) => {
      calls.removed.push(paths)
      return removeFails ? { data: null, error: { message: 'storage down' } } : { data: [], error: null }
    }),
    createSignedUrls: vi.fn(async (paths: string[]) => {
      calls.signed.push(paths)
      return {
        data: paths.map((path) =>
          noThumbs && path.includes('-thumb')
            ? { path, error: 'not found', signedUrl: '' }
            : { path, error: null, signedUrl: `https://x.supabase.co/sign/${path}` },
        ),
        error: null,
      }
    }),
  }
  const storage = { from: (name: string) => (name === PHOTO_BUCKET ? bucket : Promise.reject(new Error('wrong bucket'))) }
  return { sb: { from, rpc, storage } as unknown as Sb, db, calls }
}

beforeEach(() => clearPhotoUrlCache())

describe('createPhotoUpload', () => {
  it('signs a new path below round and tree while the tree has room', async () => {
    const { sb, calls } = fakeSb({ photos: [photo(1), photo(2)] })
    const upload = await createPhotoUpload(sb, ROUND, TREE)
    expect(upload.path).toMatch(new RegExp(`^${ROUND}/${TREE}/[0-9a-f-]{36}\\.jpg$`))
    expect(upload).toMatchObject({ token: 'tok', signedUrl: expect.stringContaining('token=tok') })
    expect(calls.signedUploads).toEqual([upload.path, thumbPath(upload.path)])
    expect(upload.thumbUrl).toContain(thumbPath(upload.path))
  })

  it('refuses a full tree before anything is uploaded', async () => {
    const full = Array.from({ length: LIMITS.treePhotos }, (_, i) => photo(i + 1))
    const { sb, calls } = fakeSb({ photos: full })
    await expect(createPhotoUpload(sb, ROUND, TREE)).rejects.toBeInstanceOf(PhotoLimitError)
    expect(calls.signedUploads).toEqual([])
  })

  it('refuses a tree of another round without signing anything', async () => {
    const { sb, calls } = fakeSb({ trees: [{ id: TREE, round_id: OTHER_ROUND }] })
    await expect(createPhotoUpload(sb, ROUND, TREE)).rejects.toThrow()
    expect(calls.signedUploads).toEqual([])
  })
})

describe('addTreePhoto', () => {
  it('rejects a path outside the round/tree prefix without touching the database or Storage', async () => {
    const { sb, calls } = fakeSb()
    const bad = [
      `${OTHER_ROUND}/${TREE}/${file(1)}`, // another round
      `${ROUND}/${TREE_B}/${file(1)}`, // another tree
      `${ROUND}/${TREE}/../${TREE_B}/${file(1)}`, // traversal
      `${ROUND}/${TREE}/${file(1).replace('.jpg', '.png')}`, // not what we signed
      `${ROUND}/${TREE}/nested/${file(1)}`,
      `${ROUND}/${TREE}/`,
      `/${ROUND}/${TREE}/${file(1)}`,
      '',
    ]
    for (const path of bad) await expect(addTreePhoto(sb, ROUND, TREE, ANNA, path)).rejects.toThrow()
    expect(calls.rpc).toEqual([])
    expect(calls.removed).toEqual([])
  })

  it('rejects a path whose object was never uploaded', async () => {
    const { sb, calls } = fakeSb({ objectExists: false })
    await expect(addTreePhoto(sb, ROUND, TREE, ANNA, NEW)).rejects.toThrow()
    expect(calls.rpc).toEqual([])
  })

  it('stores the photo for the guest, or for the organizer without a guest', async () => {
    const { sb, calls } = fakeSb()
    expect(await addTreePhoto(sb, ROUND, TREE, ANNA, NEW)).toBe('new-photo-id')
    await addTreePhoto(sb, ROUND, TREE, null, NEW)
    expect(calls.rpc).toEqual([
      ['add_tree_photo', { p_round_id: ROUND, p_tree_id: TREE, p_participant_id: ANNA, p_path: NEW }],
      ['add_tree_photo', { p_round_id: ROUND, p_tree_id: TREE, p_participant_id: null, p_path: NEW }],
    ])
    expect(calls.removed).toEqual([])
  })

  it('removes the upload that lost the race for the last slot', async () => {
    const { sb, calls } = fakeSb({ rpcError: 'photo_limit' })
    await expect(addTreePhoto(sb, ROUND, TREE, ANNA, NEW)).rejects.toBeInstanceOf(PhotoLimitError)
    expect(calls.removed).toEqual([withThumbs([NEW])])
  })

  it('removes the upload when the round ended meanwhile', async () => {
    const { sb, calls } = fakeSb({ rpcError: 'round_finished' })
    await expect(addTreePhoto(sb, ROUND, TREE, ANNA, NEW)).rejects.toBeInstanceOf(RoundFinishedError)
    expect(calls.removed).toEqual([withThumbs([NEW])])
  })

  it('keeps the object on an unknown failure – the row may exist after all', async () => {
    const { sb, calls } = fakeSb({ rpcError: 'connection reset' })
    await expect(addTreePhoto(sb, ROUND, TREE, ANNA, NEW)).rejects.toThrow()
    expect(calls.removed).toEqual([])
  })
})

describe('deleteTreePhoto', () => {
  const photos = () => [photo(1), photo(2, { participant_id: ANNA }), photo(3, { participant_id: BEN })]

  it('lets a guest delete their own photo, row and object', async () => {
    const { sb, db, calls } = fakeSb({ photos: photos() })
    expect(await deleteTreePhoto(sb, ROUND, 'photo-2', { participantId: ANNA })).toBe(true)
    expect(db.tree_photo.map((p) => p.id)).toEqual(['photo-1', 'photo-3'])
    expect(calls.removed).toEqual([withThumbs([photo(2).path])])
  })

  it("leaves other guests' and the organizer's photos to them", async () => {
    const { sb, db, calls } = fakeSb({ photos: photos() })
    expect(await deleteTreePhoto(sb, ROUND, 'photo-3', { participantId: ANNA })).toBe(false)
    expect(await deleteTreePhoto(sb, ROUND, 'photo-1', { participantId: ANNA })).toBe(false)
    expect(db.tree_photo).toHaveLength(3)
    expect(calls.removed).toEqual([])
  })

  it('lets the organizer delete any photo of the round, but none of another round', async () => {
    const { sb, db } = fakeSb({ photos: [...photos(), photo(4, { round_id: OTHER_ROUND })] })
    expect(await deleteTreePhoto(sb, ROUND, 'photo-3', { admin: true })).toBe(true)
    expect(await deleteTreePhoto(sb, ROUND, 'photo-1', { admin: true })).toBe(true)
    expect(await deleteTreePhoto(sb, ROUND, 'photo-4', { admin: true })).toBe(false)
    expect(db.tree_photo.map((p) => p.id)).toEqual(['photo-2', 'photo-4'])
  })

  it('still succeeds when Storage refuses – the row is gone, the object is only wasted space', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { sb } = fakeSb({ photos: photos(), removeFails: true })
    expect(await deleteTreePhoto(sb, ROUND, 'photo-2', { participantId: ANNA })).toBe(true)
    expect(JSON.stringify(error.mock.calls)).not.toContain(ROUND)
    error.mockRestore()
  })
})

describe('photoGalleries', () => {
  it("lists each tree's photos oldest first, says what the viewer may delete and never who uploaded", async () => {
    const { sb } = fakeSb({
      photos: [photo(3, { participant_id: BEN }), photo(1), photo(2, { participant_id: ANNA }), photo(4, { tree_id: TREE_B, path: `${ROUND}/${TREE_B}/${file(4)}` })],
    })
    const galleries = await photoGalleries(sb, ROUND, { isAdmin: false, participantId: ANNA })
    expect(galleries[TREE]).toEqual({
      count: 3,
      photos: [
        { id: 'photo-1', url: `https://x.supabase.co/sign/${photo(1).path}`, canDelete: false },
        { id: 'photo-2', url: `https://x.supabase.co/sign/${photo(2).path}`, canDelete: true },
        { id: 'photo-3', url: `https://x.supabase.co/sign/${photo(3).path}`, canDelete: false },
      ],
    })
    expect(galleries[TREE_B].count).toBe(1)
    expect(JSON.stringify(galleries)).not.toContain(ANNA)
  })

  it('can be limited to one tree, and the organizer may delete everything', async () => {
    const { sb, calls } = fakeSb({ photos: [photo(1, { participant_id: BEN }), photo(4, { tree_id: TREE_B, path: `${ROUND}/${TREE_B}/${file(4)}` })] })
    const galleries = await photoGalleries(sb, ROUND, { isAdmin: true, participantId: null }, TREE)
    expect(Object.keys(galleries)).toEqual([TREE])
    expect(galleries[TREE].photos[0].canDelete).toBe(true)
    expect(calls.signed).toEqual([[photo(1).path]])
  })
})

describe('titlePhotoUrls', () => {
  it("is each tree's oldest photo", async () => {
    const b = photo(4, { tree_id: TREE_B, path: `${ROUND}/${TREE_B}/${file(4)}` })
    const { sb } = fakeSb({ photos: [photo(2), b, photo(1)] })
    expect(await titlePhotoUrls(sb, ROUND)).toEqual({
      [TREE]: `https://x.supabase.co/sign/${photo(1).path}`,
      [TREE_B]: `https://x.supabase.co/sign/${b.path}`,
    })
  })

  it('signs nothing for a round without photos', async () => {
    const { sb, calls } = fakeSb()
    expect(await titlePhotoUrls(sb, ROUND)).toEqual({})
    expect(calls.signed).toEqual([])
  })
})

describe('titleThumbUrls', () => {
  it("is the small version of each tree's oldest photo", async () => {
    const { sb } = fakeSb({ photos: [photo(2), photo(1)] })
    expect(await titleThumbUrls(sb, ROUND)).toEqual({ [TREE]: `https://x.supabase.co/sign/${thumbPath(photo(1).path)}` })
  })

  it('falls back to the photo itself where there is no small version (older photos, failed upload)', async () => {
    const { sb } = fakeSb({ photos: [photo(1)], noThumbs: true })
    expect(await titleThumbUrls(sb, ROUND)).toEqual({ [TREE]: `https://x.supabase.co/sign/${photo(1).path}` })
  })
})

describe('titlePhotoPath', () => {
  it("is the tree's oldest photo, within the round, or null", async () => {
    const b = photo(4, { tree_id: TREE_B, path: `${ROUND}/${TREE_B}/${file(4)}` })
    const { sb } = fakeSb({ photos: [photo(2), b, photo(1), photo(0, { round_id: OTHER_ROUND })] })
    expect(await titlePhotoPath(sb, ROUND, TREE)).toBe(photo(1).path)
    expect(await titlePhotoPath(sb, ROUND, TREE_B)).toBe(b.path)
    expect(await titlePhotoPath(fakeSb().sb, ROUND, TREE)).toBeNull()
  })
})

describe('downloadPhotoDataUrl', () => {
  it('embeds the object as a JPEG data URL for the Steckbrief image', async () => {
    const { sb } = fakeSb()
    expect(await downloadPhotoDataUrl(sb, photo(1).path)).toBe('data:image/jpeg;base64,AQID')
  })

  it('is null when Storage fails – the image is made without the photo', async () => {
    const { sb } = fakeSb({ downloadFails: true })
    expect(await downloadPhotoDataUrl(sb, photo(1).path)).toBeNull()
  })
})

describe('treePhotoPaths', () => {
  it('collects the paths of a tree or of a guest, within the round', async () => {
    const { sb } = fakeSb({
      photos: [photo(1, { participant_id: ANNA }), photo(2), photo(3, { participant_id: ANNA, round_id: OTHER_ROUND })],
    })
    expect(await treePhotoPaths(sb, ROUND, { treeId: TREE })).toEqual([photo(1).path, photo(2).path])
    expect(await treePhotoPaths(sb, ROUND, { participantId: ANNA })).toEqual([photo(1).path])
  })
})

describe('deleting a tree or a guest', () => {
  it('deleteTree removes the objects of all photos of the tree', async () => {
    const { sb, calls } = fakeSb({ photos: [photo(1), photo(2, { participant_id: ANNA })] })
    await deleteTree(sb, ROUND, TREE)
    expect(calls.removed).toEqual([withThumbs([photo(1).path, photo(2).path])])
  })

  it('deleteTree keeps the objects when the round runs and the tree stays', async () => {
    const { sb, calls } = fakeSb({ photos: [photo(1)], rpcError: 'structure_locked' })
    await expect(deleteTree(sb, ROUND, TREE)).rejects.toBeInstanceOf(StructureLockedError)
    expect(calls.removed).toEqual([])
  })

  it("removeParticipant removes the objects of the guest's photos", async () => {
    const { sb, calls, db } = fakeSb({ photos: [photo(1), photo(2, { participant_id: ANNA }), photo(3, { participant_id: BEN })] })
    expect(await removeParticipant(sb, ROUND, ANNA)).toBe(true)
    expect(db.participant.map((p) => p.id)).toEqual([BEN])
    expect(calls.removed).toEqual([withThumbs([photo(2).path])])
  })
})
