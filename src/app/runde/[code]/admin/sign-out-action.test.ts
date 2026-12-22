import { beforeEach, expect, it, vi } from 'vitest'
import { getAdminRound } from '@/lib/data'
import { clearAdminCookie } from '@/lib/auth/admin-session'
import { clearParticipantCookie } from '@/lib/auth/participant-session'
import { signOutAction } from './actions'

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('next/navigation', () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`redirect:${url}`)
  }),
}))
vi.mock('@/db/supabase', () => ({ getSupabase: () => ({}) }))
vi.mock('@/lib/data', () => ({ getAdminRound: vi.fn() }))
vi.mock('@/lib/auth/admin-session', () => ({ clearAdminCookie: vi.fn() }))
vi.mock('@/lib/auth/participant-session', () => ({ clearParticipantCookie: vi.fn() }))

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getAdminRound).mockResolvedValue({ id: 't1', code: '8GXBW5', status: 'active' } as never)
})

it('ends the admin sign-in on this device and leads to the PIN login', async () => {
  await expect(signOutAction('8gxbw5')).rejects.toThrow('redirect:/manage?code=8GXBW5&signedout=1')
  expect(clearAdminCookie).toHaveBeenCalledWith('8GXBW5')
})

it('keeps the host signed in as a guest', async () => {
  await expect(signOutAction('8GXBW5')).rejects.toThrow('redirect:')
  expect(clearParticipantCookie).not.toHaveBeenCalled()
})
