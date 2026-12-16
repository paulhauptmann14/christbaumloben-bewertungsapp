import { beforeEach, expect, it, vi } from 'vitest'
import { revalidatePath } from 'next/cache'
import { getAdminRound } from '@/lib/data'
import { setLiveResults } from '@/server/rounds'
import { setLiveResultsAction } from './actions'

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/db/supabase', () => ({ getSupabase: () => ({}) }))
vi.mock('@/lib/data', () => ({ getAdminRound: vi.fn() }))
vi.mock('@/lib/auth/admin-session', () => ({ clearAdminCookie: vi.fn() }))
vi.mock('@/lib/auth/participant-session', () => ({ clearParticipantCookie: vi.fn() }))
vi.mock('@/server/rounds', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/server/rounds')>()),
  setLiveResults: vi.fn(),
}))

const form = (enabled: string) => {
  const fd = new FormData()
  fd.set('enabled', enabled)
  return fd
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getAdminRound).mockResolvedValue({ id: 't1', code: '8GXBW5', status: 'active' } as never)
})

it('switches live results off and on in any status and refreshes the round pages', async () => {
  expect(await setLiveResultsAction('8GXBW5', undefined, form('false'))).toMatchObject({ ok: true })
  expect(setLiveResults).toHaveBeenLastCalledWith({}, 't1', false)
  expect(await setLiveResultsAction('8GXBW5', undefined, form('true'))).toMatchObject({ ok: true })
  expect(setLiveResults).toHaveBeenLastCalledWith({}, 't1', true)
  expect(revalidatePath).toHaveBeenCalledWith('/runde/8GXBW5', 'layout')
})

it('does nothing without admin access', async () => {
  vi.mocked(getAdminRound).mockRejectedValue(new Error('redirect'))
  await expect(setLiveResultsAction('8GXBW5', undefined, form('false'))).rejects.toThrow('redirect')
  expect(setLiveResults).not.toHaveBeenCalled()
})

it('rejects anything but true or false', async () => {
  expect(await setLiveResultsAction('8GXBW5', undefined, form('maybe'))).toMatchObject({ message: expect.any(String) })
  expect(setLiveResults).not.toHaveBeenCalled()
})
