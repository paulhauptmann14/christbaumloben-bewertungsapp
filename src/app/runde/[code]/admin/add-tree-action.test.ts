import { beforeEach, expect, it, vi } from 'vitest'
import { revalidatePath } from 'next/cache'
import { getAdminRound } from '@/lib/data'
import { RoundFinishedError } from '@/server/structure'
import { addTree } from '@/server/trees'
import { addTreeAction } from './actions'

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/db/supabase', () => ({ getSupabase: () => ({}) }))
vi.mock('@/lib/data', () => ({ getAdminRound: vi.fn() }))
vi.mock('@/lib/auth/admin-session', () => ({ clearAdminCookie: vi.fn() }))
vi.mock('@/lib/auth/participant-session', () => ({ clearParticipantCookie: vi.fn() }))
vi.mock('@/server/trees', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/server/trees')>()),
  addTree: vi.fn(),
}))

const ENDED = { message: 'Die Runde ist beendet. Neue Bäume gehen nicht mehr.' }
const round = (status: string) => ({ id: 't1', code: '8GXBW5', status })
const form = (name = 'Nordmann') => {
  const fd = new FormData()
  fd.set('name', name)
  return fd
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getAdminRound).mockResolvedValue(round('active') as never)
  vi.mocked(addTree).mockResolvedValue({ id: 'tree1', position: 3 } as never)
})

it('checks admin access first, adds the tree and returns its id and number', async () => {
  expect(await addTreeAction('8GXBW5', undefined, form())).toEqual({ ok: true, treeId: 'tree1', position: 3 })
  expect(getAdminRound).toHaveBeenCalledWith('8GXBW5')
  expect(addTree).toHaveBeenCalledWith({}, 't1', expect.objectContaining({ name: 'Nordmann' }))
  expect(revalidatePath).toHaveBeenCalledWith('/runde/8GXBW5', 'layout')
})

it('adds trees in the preparation, too', async () => {
  vi.mocked(getAdminRound).mockResolvedValue(round('setup') as never)
  expect((await addTreeAction('8GXBW5', undefined, form()))?.ok).toBe(true)
})

it('does nothing without admin access', async () => {
  vi.mocked(getAdminRound).mockRejectedValue(new Error('redirect'))
  await expect(addTreeAction('8GXBW5', undefined, form())).rejects.toThrow('redirect')
  expect(addTree).not.toHaveBeenCalled()
})

it('refuses new trees once the round is finished', async () => {
  vi.mocked(getAdminRound).mockResolvedValue(round('finished') as never)
  expect(await addTreeAction('8GXBW5', undefined, form())).toEqual(ENDED)
  expect(addTree).not.toHaveBeenCalled()
  expect(revalidatePath).not.toHaveBeenCalled()
})

it('explains the refusal when the round ended in the meantime (database says round_finished)', async () => {
  vi.mocked(addTree).mockRejectedValue(new RoundFinishedError())
  expect(await addTreeAction('8GXBW5', undefined, form())).toEqual(ENDED)
})

it('passes other errors on', async () => {
  vi.mocked(addTree).mockRejectedValue(new Error('db down'))
  await expect(addTreeAction('8GXBW5', undefined, form())).rejects.toThrow('db down')
})

it('still validates the name', async () => {
  const result = await addTreeAction('8GXBW5', undefined, form('  '))
  expect(result?.fieldErrors?.name).toBeTruthy()
  expect(addTree).not.toHaveBeenCalled()
})
