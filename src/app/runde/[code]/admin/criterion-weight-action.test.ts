import { beforeEach, expect, it, vi } from 'vitest'
import { revalidatePath } from 'next/cache'
import { getAdminRound } from '@/lib/data'
import { setCriterionWeight } from '@/server/criteria'
import { setCriterionWeightAction } from './actions'

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/db/supabase', () => ({ getSupabase: () => ({}) }))
vi.mock('@/lib/data', () => ({ getAdminRound: vi.fn() }))
vi.mock('@/lib/auth/admin-session', () => ({ clearAdminCookie: vi.fn() }))
vi.mock('@/lib/auth/participant-session', () => ({ clearParticipantCookie: vi.fn() }))
vi.mock('@/server/criteria', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/server/criteria')>()),
  setCriterionWeight: vi.fn(),
}))

const CRITERION = '6f1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d'
const form = (weight: string) => {
  const fd = new FormData()
  fd.set('weight', weight)
  return fd
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getAdminRound).mockResolvedValue({ id: 't1', code: '8GXBW5', status: 'active' } as never)
})

it('sets the weight during the round and refreshes the round pages', async () => {
  expect(await setCriterionWeightAction('8GXBW5', CRITERION, undefined, form('2'))).toMatchObject({ ok: true })
  expect(setCriterionWeight).toHaveBeenCalledWith({}, 't1', CRITERION, 2)
  expect(revalidatePath).toHaveBeenCalledWith('/runde/8GXBW5', 'layout')
})

it('refuses once the round is finished', async () => {
  vi.mocked(getAdminRound).mockResolvedValue({ id: 't1', code: '8GXBW5', status: 'finished' } as never)
  expect(await setCriterionWeightAction('8GXBW5', CRITERION, undefined, form('2'))).toMatchObject({
    message: expect.stringMatching(/beendet/),
  })
  expect(setCriterionWeight).not.toHaveBeenCalled()
})

it('rejects weights outside 1–3 and a bad criterion id', async () => {
  for (const weight of ['0', '4', '1.5', 'x']) {
    expect(await setCriterionWeightAction('8GXBW5', CRITERION, undefined, form(weight))).toMatchObject({ message: expect.any(String) })
  }
  expect(await setCriterionWeightAction('8GXBW5', 'nope', undefined, form('2'))).toMatchObject({ message: expect.any(String) })
  expect(setCriterionWeight).not.toHaveBeenCalled()
})

it('does nothing without admin access', async () => {
  vi.mocked(getAdminRound).mockRejectedValue(new Error('redirect'))
  await expect(setCriterionWeightAction('8GXBW5', CRITERION, undefined, form('2'))).rejects.toThrow('redirect')
  expect(setCriterionWeight).not.toHaveBeenCalled()
})
