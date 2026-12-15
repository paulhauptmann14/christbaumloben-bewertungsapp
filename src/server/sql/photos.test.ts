import type { PGlite } from '@electric-sql/pglite'
import { beforeEach, describe, expect, it } from 'vitest'
import { createSqlDb } from '@/test/sql-db'
import { rows } from './helpers'

let db: PGlite
beforeEach(async () => {
  db = await createSqlDb()
})

describe('bucket tree-photos', () => {
  it('is private, capped at 5 MiB and limited to JPEG, PNG and WebP', async () => {
    const [bucket] = await rows<{ public: boolean; file_size_limit: string | number; allowed_mime_types: string[] }>(
      db,
      `select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'tree-photos'`,
    )
    expect(bucket.public).toBe(false)
    expect(Number(bucket.file_size_limit)).toBe(5242880)
    expect(bucket.allowed_mime_types).toEqual(['image/jpeg', 'image/png', 'image/webp'])
  })
})
