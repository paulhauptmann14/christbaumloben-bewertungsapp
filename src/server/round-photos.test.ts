import { describe, expect, it, vi } from 'vitest'
import type { Sb } from '@/db/supabase'
import { PHOTO_BUCKET } from './photos'

vi.mock('server-only', () => ({}))

const R1 = '11111111-1111-4111-8111-111111111111'
const R2 = '22222222-2222-4222-8222-222222222222'
const T1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const T2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const f = (round: string, tree: string, n: number) => `${round}/${tree}/0000000${n}-0000-4000-8000-000000000000.jpg`

/**
 * Fake Supabase client: a Storage bucket with `list` (one folder level, paginated like the real one:
 * folders come back with id null) and `remove`, plus the `round` table for delete and the existence check.
 */
function fakeSb(objects: string[], existingRounds: string[] = [], purged: { photoPaths: string[] } = { photoPaths: [] }) {
  const stored = new Set(objects)
  const removeCalls: string[][] = []
  const list = vi.fn(async (path: string, opts: { limit?: number; offset?: number } = {}) => {
    const prefix = path === '' ? '' : `${path}/`
    const children = new Map<string, boolean>() // name -> is a file
    for (const key of stored) {
      if (!key.startsWith(prefix)) continue
      const rest = key.slice(prefix.length).split('/')
      children.set(rest[0], rest.length === 1)
    }
    const all = [...children].map(([name, isFile]) => ({ name, id: isFile ? 'obj' : null }))
    const { limit = 100, offset = 0 } = opts
    return { data: all.slice(offset, offset + limit), error: null }
  })
  const remove = vi.fn(async (paths: string[]) => {
    removeCalls.push(paths)
    for (const p of paths) stored.delete(p)
    return { data: [], error: null }
  })
  const rounds = new Set(existingRounds)
  const from = vi.fn((table: string) => {
    if (table !== 'round') throw new Error(`unexpected table ${table}`)
    return {
      delete: () => ({
        eq: async (_col: string, id: string) => {
          rounds.delete(id)
          return { error: null }
        },
      }),
      select: () => ({
        in: async (_col: string, ids: string[]) => ({ data: ids.filter((id) => rounds.has(id)).map((id) => ({ id })), error: null }),
      }),
    }
  })
  const rpc = vi.fn(async () => ({ data: { rounds: 1, sessions: 0, photoPaths: purged.photoPaths }, error: null }))
  const storage = { from: (name: string) => (name === PHOTO_BUCKET ? { list, remove } : Promise.reject(new Error('wrong bucket'))) }
  return { sb: { from, rpc, storage } as unknown as Sb, stored, removeCalls, list, remove, rounds }
}

describe('removeRoundPhotos', () => {
  it('removes every object below the round, confirmed or not, and nothing of other rounds', async () => {
    const { removeRoundPhotos } = await import('./photos')
    const { sb, stored } = fakeSb([f(R1, T1, 1), f(R1, T1, 2), f(R1, T2, 3), f(R2, T1, 4)])
    await removeRoundPhotos(sb, R1)
    expect([...stored]).toEqual([f(R2, T1, 4)])
  })

  it('pages through folders with more entries than one list call returns', async () => {
    const { removeRoundPhotos } = await import('./photos')
    const many = Array.from({ length: 250 }, (_, i) => `${R1}/${T1}/${String(i).padStart(8, '0')}-0000-4000-8000-000000000000.jpg`)
    const { sb, stored } = fakeSb(many)
    await removeRoundPhotos(sb, R1)
    expect(stored.size).toBe(0)
  })

  it('does nothing for a round without objects', async () => {
    const { removeRoundPhotos } = await import('./photos')
    const { sb, removeCalls } = fakeSb([f(R2, T1, 1)])
    await removeRoundPhotos(sb, R1)
    expect(removeCalls).toEqual([])
  })
})

describe('deleteRound', () => {
  it('also removes photos that were uploaded but never confirmed', async () => {
    const { deleteRound } = await import('./rounds')
    const { sb, stored } = fakeSb([f(R1, T1, 1), f(R1, T2, 2), f(R2, T1, 3)], [R1, R2])
    await deleteRound(sb, R1)
    expect([...stored]).toEqual([f(R2, T1, 3)])
  })

  it('still resolves when Storage is down: the row is gone, the cron sweep removes the leftovers', async () => {
    const { deleteRound } = await import('./rounds')
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { sb, rounds, list } = fakeSb([f(R1, T1, 1)], [R1, R2])
    list.mockRejectedValue(new Error('storage unavailable'))
    await expect(deleteRound(sb, R1)).resolves.toBeUndefined()
    expect([...rounds]).toEqual([R2])
    // Logged without the round id or paths
    expect(error).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(error.mock.calls)).not.toContain(R1)
    error.mockRestore()
  })

  it('still resolves when removing the objects fails', async () => {
    const { deleteRound } = await import('./rounds')
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { sb, rounds, remove } = fakeSb([f(R1, T1, 1)], [R1])
    remove.mockRejectedValue(new Error('storage unavailable'))
    await expect(deleteRound(sb, R1)).resolves.toBeUndefined()
    expect(rounds.size).toBe(0)
    error.mockRestore()
  })
})

describe('purgeExpired', () => {
  it('removes all objects of the purged rounds, including unconfirmed uploads', async () => {
    const { purgeExpired } = await import('./rounds')
    // R1 is gone from the table after the purge, R2 still exists
    const { sb, stored } = fakeSb([f(R1, T1, 1), f(R1, T2, 2), f(R2, T1, 3)], [R2], { photoPaths: [f(R1, T1, 1)] })
    await purgeExpired(sb)
    expect([...stored]).toEqual([f(R2, T1, 3)])
  })

  it('leaves the objects of rounds that still exist alone', async () => {
    const { purgeExpired } = await import('./rounds')
    const { sb, stored } = fakeSb([f(R1, T1, 1), f(R2, T1, 3)], [R1, R2])
    await purgeExpired(sb)
    expect(stored.size).toBe(2)
  })
})
