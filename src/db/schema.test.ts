import { beforeEach, expect, it } from 'vitest'
import { sql } from 'drizzle-orm'
import { createTestDb } from '@/test/db'
import type { Db } from '@/db/types'
import { rounds, trees } from '@/db/schema'

let db: Db
beforeEach(async () => {
  db = await createTestDb()
})

async function insertRound(code = 'ABCDEF') {
  const [t] = await db.insert(rounds).values({ code, name: 'T', adminPinHash: 'x' }).returning()
  return t
}

it('applies defaults to a new round', async () => {
  const t = await insertRound()
  expect(t.status).toBe('setup')
  expect(t.pinFailedAttempts).toBe(0)
})

it('rejects duplicate tree positions within a round', async () => {
  const t = await insertRound()
  await db.insert(trees).values({ roundId: t.id, position: 1, name: 'A' })
  await expect(db.insert(trees).values({ roundId: t.id, position: 1, name: 'B' })).rejects.toThrow()
})

it('allows the same position in different rounds', async () => {
  const a = await insertRound('AAAAAA')
  const b = await insertRound('BBBBBB')
  await db.insert(trees).values({ roundId: a.id, position: 1, name: 'A' })
  await expect(db.insert(trees).values({ roundId: b.id, position: 1, name: 'B' })).resolves.toBeDefined()
})

it('indexes every foreign key column, so lookups and cascading deletes need no full table scan', async () => {
  // Postgres creates no index for a foreign key; without one, deleting a parent row scans the child table
  const result = await db.execute(sql`
    select c.conrelid::regclass::text as "table", a.attname as "column"
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f'
      and not exists (
        select 1 from pg_index i where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1]
      )
    order by 1, 2
  `)
  expect((result as unknown as { rows: unknown[] }).rows).toEqual([])
})

it('indexes round.created_at for the daily clean-up', async () => {
  const result = await db.execute(sql`
    select 1 from pg_index i
    join pg_attribute a on a.attrelid = i.indrelid and a.attnum = i.indkey[0]
    where i.indrelid = 'round'::regclass and a.attname = 'created_at'
  `)
  expect((result as unknown as { rows: unknown[] }).rows).toHaveLength(1)
})
