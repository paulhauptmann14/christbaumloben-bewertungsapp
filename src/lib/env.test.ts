import { expect, it } from 'vitest'
import { validateEnv } from './env'

const ok = {
  SUPABASE_URL: 'https://abc.supabase.co',
  SUPABASE_SECRET_KEY: 'sb_secret_test',
  SESSION_SECRET: 'x'.repeat(32),
}

it('accepts a complete environment', () => {
  expect(validateEnv(ok)).toEqual([])
})

it('reports missing Supabase settings and short or missing secret', () => {
  expect(validateEnv({ ...ok, SUPABASE_URL: undefined })).toEqual(['SUPABASE_URL fehlt'])
  expect(validateEnv({ ...ok, SUPABASE_SECRET_KEY: undefined })).toEqual(['SUPABASE_SECRET_KEY fehlt'])
  expect(validateEnv({ ...ok, SESSION_SECRET: 'short' })).toEqual(['SESSION_SECRET muss mindestens 32 Zeichen lang sein'])
  expect(validateEnv({})).toHaveLength(3)
})
