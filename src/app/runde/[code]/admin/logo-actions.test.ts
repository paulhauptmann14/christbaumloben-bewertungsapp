import { beforeEach, expect, it, vi } from 'vitest'
import { revalidatePath } from 'next/cache'
import { getAdminRound } from '@/lib/data'
import { clearLogo, confirmLogo, createLogoUpload } from '@/server/logo'
import { clearLogoAction, confirmLogoAction, createLogoUploadAction } from './actions'

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/db/supabase', () => ({ getSupabase: () => ({}) }))
vi.mock('@/lib/data', () => ({ getAdminRound: vi.fn() }))
vi.mock('@/lib/auth/admin-session', () => ({ clearAdminCookie: vi.fn() }))
vi.mock('@/lib/auth/participant-session', () => ({ clearParticipantCookie: vi.fn() }))
vi.mock('@/server/logo', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/server/logo')>()),
  createLogoUpload: vi.fn(),
  confirmLogo: vi.fn(),
  clearLogo: vi.fn(),
}))

const PATH = 't1/logo/44444444-4444-4444-8444-444444444444.png'

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getAdminRound).mockResolvedValue({ id: 't1', code: '8GXBW5', status: 'finished' } as never)
})

it('checks admin access first in every logo action, in every status', async () => {
  vi.mocked(createLogoUpload).mockResolvedValue({ path: PATH, token: 'tok', signedUrl: 'https://x' })
  expect(await createLogoUploadAction('8GXBW5')).toEqual({ ok: true, path: PATH, token: 'tok', signedUrl: 'https://x' })
  expect(await confirmLogoAction('8GXBW5', PATH)).toEqual({ ok: true })
  expect(await clearLogoAction('8GXBW5')).toEqual({ ok: true })
  expect(getAdminRound).toHaveBeenCalledTimes(3)
  expect(confirmLogo).toHaveBeenCalledWith({}, 't1', PATH)
  expect(clearLogo).toHaveBeenCalledWith({}, 't1')
  expect(revalidatePath).toHaveBeenCalledWith('/runde/8GXBW5', 'layout')
})

it('does nothing without admin access', async () => {
  vi.mocked(getAdminRound).mockRejectedValue(new Error('redirect'))
  await expect(createLogoUploadAction('8GXBW5')).rejects.toThrow('redirect')
  await expect(confirmLogoAction('8GXBW5', PATH)).rejects.toThrow('redirect')
  await expect(clearLogoAction('8GXBW5')).rejects.toThrow('redirect')
  expect(createLogoUpload).not.toHaveBeenCalled()
  expect(confirmLogo).not.toHaveBeenCalled()
  expect(clearLogo).not.toHaveBeenCalled()
})

it('rejects a path that is not a string without calling the service', async () => {
  expect(await confirmLogoAction('8GXBW5', 42 as never)).toMatchObject({ message: expect.any(String) })
  expect(confirmLogo).not.toHaveBeenCalled()
})

it('answers with a message when the service refuses the path or Storage fails', async () => {
  vi.mocked(confirmLogo).mockRejectedValue(new Error('Invalid logo path'))
  expect(await confirmLogoAction('8GXBW5', 'x/logo/y.png')).toEqual({ message: expect.stringContaining('Logo') })
  vi.mocked(createLogoUpload).mockRejectedValue(new Error('boom'))
  expect(await createLogoUploadAction('8GXBW5')).toEqual({ ok: false, message: expect.stringContaining('Logo') })
})
