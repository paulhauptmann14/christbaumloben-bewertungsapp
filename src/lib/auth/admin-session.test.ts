import { beforeEach, expect, it, vi } from 'vitest'
import { isAdmin, requireAdmin } from './admin-session'
import { signAdminToken } from './admin-token'

const jar = new Map<string, string>()
vi.mock('server-only', () => ({}))
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined) }),
}))
vi.mock('next/navigation', () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`redirect:${url}`)
  }),
}))

const SECRET = 'test-secret-with-at-least-32-characters!'
const round = { id: '11111111-1111-4111-8111-111111111111', code: '8GXBW5' }
const tokenFor = (roundId: string) => signAdminToken(roundId, new Date(Date.now() + 60_000), SECRET)

beforeEach(() => {
  jar.clear()
  vi.stubEnv('SESSION_SECRET', SECRET)
})

it('accepts a token for this round under its cookie', async () => {
  jar.set(`cb_a_${round.code}`, tokenFor(round.id))
  expect(await isAdmin(round)).toBe(true)
})

it('rejects a valid token of another round placed under this cookie', async () => {
  jar.set(`cb_a_${round.code}`, tokenFor('22222222-2222-4222-8222-222222222222'))
  expect(await isAdmin(round)).toBe(false)
})

it('rejects a missing cookie and a token stored under another code', async () => {
  expect(await isAdmin(round)).toBe(false)
  jar.set('cb_a_OTHER1', tokenFor(round.id))
  expect(await isAdmin(round)).toBe(false)
})

it('sends non-admins to the PIN login for this code', async () => {
  await expect(requireAdmin(round)).rejects.toThrow(`redirect:/manage?code=${round.code}`)
})
