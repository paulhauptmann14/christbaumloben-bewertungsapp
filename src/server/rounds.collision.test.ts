import { beforeEach, expect, it, vi } from 'vitest'

vi.mock('@/lib/runde/code', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/runde/code')>()
  return { ...actual, generateCode: vi.fn() }
})

import { generateCode } from '@/lib/runde/code'
import { createTestDb } from '@/test/db'
import type { Db } from '@/db/types'
import { createRound } from './rounds'

let db: Db
beforeEach(async () => {
  db = await createTestDb()
})

it('retries with a new code when the code is already taken', async () => {
  vi.mocked(generateCode)
    .mockReturnValueOnce('AAAAAA')
    .mockReturnValueOnce('AAAAAA')
    .mockReturnValueOnce('BBBBBB')
  const input = { name: 'T', preset: 'simple' as const, pin: '1234' }
  expect((await createRound(db, input)).code).toBe('AAAAAA')
  expect((await createRound(db, input)).code).toBe('BBBBBB')
})
