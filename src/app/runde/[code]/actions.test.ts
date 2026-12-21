import { beforeEach, expect, it, vi } from 'vitest'
import { revalidatePath } from 'next/cache'
import { getCurrentParticipant, setParticipantCookie } from '@/lib/auth/participant-session'
import { getRound, requireRound } from '@/lib/data'
import { joinRound, rejoinRound } from '@/server/participants'
import { listCriteria } from '@/server/criteria'
import { getOwnTreeId, setOwnTree } from '@/server/own-tree'
import { saveGuestRating } from '@/server/ratings'
import { getTreeById } from '@/server/trees'
import { joinAction, rejoinAction, resendRatingAction, saveRatingAction, setOwnTreeAction } from './actions'

// Like the real ones, redirect() and notFound() end the action
vi.mock('next/navigation', () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`redirect:${url}`)
  }),
  notFound: vi.fn(() => {
    throw new Error('notFound')
  }),
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/db/supabase', () => ({ getSupabase: () => ({}) }))
vi.mock('@/lib/data', () => ({ requireRound: vi.fn(), getRound: vi.fn() }))
vi.mock('@/lib/auth/participant-session', () => ({ getCurrentParticipant: vi.fn(), setParticipantCookie: vi.fn() }))
vi.mock('@/lib/auth/admin-session', () => ({ isAdmin: vi.fn() }))
vi.mock('@/server/criteria', () => ({ listCriteria: vi.fn(async () => [{ id: 'c1', name: 'Geschmack', scaleMin: 1, scaleMax: 5 }]) }))
vi.mock('@/lib/env', () => ({ getSessionSecret: () => 'secret' }))
vi.mock('@/server/participants', () => ({ joinRound: vi.fn(), rejoinRound: vi.fn() }))
vi.mock('@/server/own-tree', () => ({ getOwnTreeId: vi.fn(), setOwnTree: vi.fn() }))
vi.mock('@/server/ratings', () => ({ saveGuestRating: vi.fn() }))
vi.mock('@/server/trees', () => ({ getTreeById: vi.fn() }))

const TREE_ID = '11111111-1111-4111-8111-111111111111'
const round = (status: string) => ({ id: 't1', code: '8GXBW5', status })
const form = () => {
  const fd = new FormData()
  fd.set('c_c1', '4')
  return fd
}
// shownPosition = the number the guest saw when the page was rendered
const save = (treeId = TREE_ID, shownPosition: unknown = 1) =>
  saveRatingAction('8GXBW5', treeId, shownPosition, undefined, form())

const PAUSED = {
  message: 'Der Organisator hat kurz angehalten. Deine Sterne stehen noch hier – speicher gleich nochmal.',
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireRound).mockResolvedValue(round('active') as never)
  vi.mocked(getRound).mockResolvedValue(round('active') as never)
  vi.mocked(getCurrentParticipant).mockResolvedValue({ id: 'p1', name: 'Anna' })
  vi.mocked(saveGuestRating).mockResolvedValue({ ok: true, position: 1, total: 2 })
  vi.mocked(getTreeById).mockResolvedValue({ id: TREE_ID, position: 1 } as never)
})

it('saves and moves on to the next tree', async () => {
  await expect(save()).rejects.toThrow('redirect:/runde/8GXBW5/baum/2?saved=1')
  expect(saveGuestRating).toHaveBeenCalledWith({}, {
    roundId: 't1',
    participantId: 'p1',
    treeId: TREE_ID,
    shownPosition: 1,
    values: { c1: 4 },
    praise: null,
    beer: null,
    schnaps: null,
    beerName: null,
    schnapsName: null,
  })
})

it('passes the drink counts of the form on', async () => {
  const fd = form()
  fd.set('beer', '2')
  fd.set('schnaps', '0')
  await expect(saveRatingAction('8GXBW5', TREE_ID, 1, undefined, fd)).rejects.toThrow('redirect')
  expect(saveGuestRating).toHaveBeenCalledWith({}, expect.objectContaining({ beer: 2, schnaps: 0 }))
})

it('passes the drink names of the form on', async () => {
  const fd = form()
  fd.set('beerName', ' Augustiner Helles ')
  fd.set('schnapsName', 'Williams')
  await expect(saveRatingAction('8GXBW5', TREE_ID, 1, undefined, fd)).rejects.toThrow('redirect')
  expect(saveGuestRating).toHaveBeenCalledWith({}, expect.objectContaining({ beerName: 'Augustiner Helles', schnapsName: 'Williams' }))
})

it('moves on from the number the tree has when saved', async () => {
  vi.mocked(getTreeById).mockResolvedValue({ id: TREE_ID, position: 2 } as never)
  vi.mocked(saveGuestRating).mockResolvedValue({ ok: true, position: 2, total: 2 })
  await expect(save(TREE_ID, 2)).rejects.toThrow('redirect:/runde/8GXBW5?saved=2')
})

it('sends visitors without a seat back to joining', async () => {
  vi.mocked(getCurrentParticipant).mockResolvedValue(null)
  await expect(save()).rejects.toThrow('redirect:/runde/8GXBW5')
  // Also while paused: the seat is checked first, even though the lookups run side by side
  vi.mocked(requireRound).mockResolvedValue(round('setup') as never)
  await expect(save()).rejects.toThrow('redirect:/runde/8GXBW5')
  expect(saveGuestRating).not.toHaveBeenCalled()
})

it('keeps the guest calm when the host paused the round, and sends them to the results once it ended', async () => {
  vi.mocked(getRound).mockResolvedValue(round('setup') as never)
  expect(await save()).toEqual(PAUSED)
  vi.mocked(getRound).mockResolvedValue(round('finished') as never)
  // ?ended=1 lets the results page explain the jump
  await expect(save()).rejects.toThrow('redirect:/runde/8GXBW5/ergebnis?ended=1')
  expect(saveGuestRating).not.toHaveBeenCalled()
  // Nothing to load for a refused save
  expect(getTreeById).not.toHaveBeenCalled()
  expect(listCriteria).not.toHaveBeenCalled()
})

it('names the criteria without stars', async () => {
  const fd = new FormData()
  fd.set('c_c1', '')
  const result = await saveRatingAction('8GXBW5', TREE_ID, 1, undefined, fd)
  expect(result?.message).toBe('Bei Geschmack fehlen noch Sterne.')
  expect(result?.fieldErrors).toHaveProperty('c_c1')
  expect(saveGuestRating).not.toHaveBeenCalled()
})

it('gives the same answers when the status changed only while saving', async () => {
  // The lookup still said 'active' – the transaction in saveGuestRating has the last word
  vi.mocked(saveGuestRating).mockResolvedValueOnce({ ok: false, reason: 'paused' })
  expect(await save()).toEqual(PAUSED)
  vi.mocked(saveGuestRating).mockResolvedValueOnce({ ok: false, reason: 'finished' })
  await expect(save()).rejects.toThrow('redirect:/runde/8GXBW5/ergebnis?ended=1')
  expect(revalidatePath).not.toHaveBeenCalled()
})

it('refuses when the tree got another number since the page was opened (moved)', async () => {
  // The guest looks at "Baum #2" – meanwhile that tree moved to #4, so the tree in front of them is another one
  vi.mocked(getTreeById).mockResolvedValue({ id: TREE_ID, position: 4 } as never)
  const result = await save(TREE_ID, 2)
  expect(result).toMatchObject({ reload: true })
  expect(result?.message).toMatch(/Reihenfolge.*geändert.*Baum #2/)
  expect(saveGuestRating).not.toHaveBeenCalled()
  // Moved only while saving: the transaction says so with the same answer
  vi.mocked(getTreeById).mockResolvedValue({ id: TREE_ID, position: 2 } as never)
  vi.mocked(saveGuestRating).mockResolvedValue({ ok: false, reason: 'moved' })
  expect(await save(TREE_ID, 2)).toMatchObject({ reload: true })
  expect(revalidatePath).not.toHaveBeenCalled()
})

it('reports a moved or deleted tree before missing stars, so the guest does not fix stars in vain', async () => {
  const fd = new FormData()
  fd.set('c_c1', '')
  vi.mocked(getTreeById).mockResolvedValue({ id: TREE_ID, position: 3 } as never)
  expect(await saveRatingAction('8GXBW5', TREE_ID, 1, undefined, fd)).toMatchObject({ reload: true })
  vi.mocked(getTreeById).mockResolvedValue(null)
  expect(await saveRatingAction('8GXBW5', TREE_ID, 1, undefined, fd)).toEqual({ message: 'Diesen Baum gibt es nicht mehr.' })
})

it('treats a tampered position like a changed order', async () => {
  for (const bad of ['2', 0, 1.5, null]) {
    expect(await save(TREE_ID, bad)).toMatchObject({ reload: true })
  }
  expect(saveGuestRating).not.toHaveBeenCalled()
})

it('refuses trees of other rounds and malformed ids', async () => {
  vi.mocked(getTreeById).mockResolvedValue(null)
  expect(await save()).toEqual({ message: 'Diesen Baum gibt es nicht mehr.' })
  expect(await save('not-a-uuid')).toEqual({ message: 'Diesen Baum gibt es nicht mehr.' })
  // Deleted only while saving
  vi.mocked(getTreeById).mockResolvedValue({ id: TREE_ID, position: 1 } as never)
  vi.mocked(saveGuestRating).mockResolvedValue({ ok: false, reason: 'tree_gone' })
  expect(await save()).toEqual({ message: 'Diesen Baum gibt es nicht mehr.' })
  expect(saveGuestRating).toHaveBeenCalledTimes(1)
})

it('keeps the guest on the page with a calm message when saving fails (db or network error)', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.mocked(saveGuestRating).mockRejectedValueOnce(new Error('fetch failed'))
  expect(await save()).toEqual({ message: 'Speichern hat nicht geklappt. Bitte versuch es gleich nochmal.' })
  expect(revalidatePath).not.toHaveBeenCalled()
  // Logged without names or ids
  expect(error).toHaveBeenCalledTimes(1)
  expect(JSON.stringify(error.mock.calls)).not.toMatch(/Anna|p1|t1|8GXBW5/)
  error.mockRestore()
})

const LINK = `${TREE_ID}.abcdefghijklmnopqrstuv`
const rejoin = (link: unknown = LINK) => rejoinAction('8gxbw5', link)
const EXPIRES = new Date('2026-12-01T00:00:00Z')

it('signs this device in as the guest of the rejoin link', async () => {
  vi.mocked(rejoinRound).mockResolvedValue({ participant: { id: 'p1', name: 'Anna' }, token: 'tok', expiresAt: EXPIRES })
  await expect(rejoin()).rejects.toThrow('redirect:/runde/8GXBW5')
  expect(rejoinRound).toHaveBeenCalledWith({}, 't1', LINK, 'secret')
  expect(setParticipantCookie).toHaveBeenCalledWith('8GXBW5', 'tok', EXPIRES)
  expect(revalidatePath).toHaveBeenCalledWith('/runde/8GXBW5', 'layout')
})

it('refuses locked, foreign or tampered rejoin links without signing in', async () => {
  vi.mocked(rejoinRound).mockResolvedValue(null)
  const message = { message: 'Dieser Link gilt nicht mehr. Frag den Organisator nach einem neuen.' }
  expect(await rejoin()).toEqual(message)
  // Bound arguments come from the client: anything but a short string never reaches the service
  for (const bad of [null, 42, { id: 'p1' }, 'x'.repeat(101)]) expect(await rejoin(bad)).toEqual(message)
  expect(rejoinRound).toHaveBeenCalledTimes(1)
  expect(setParticipantCookie).not.toHaveBeenCalled()
})

it('sends rejoining guests of a finished round to the results', async () => {
  vi.mocked(requireRound).mockResolvedValue(round('finished') as never)
  await expect(rejoin()).rejects.toThrow('redirect:/runde/8GXBW5/ergebnis')
  expect(rejoinRound).not.toHaveBeenCalled()
  expect(setParticipantCookie).not.toHaveBeenCalled()
})

// A rating kept on the phone (no network) is sent later with the same checks – but never redirects,
// the guest may be looking at another page by then
const resend = (treeId = TREE_ID, shownPosition: unknown = 1, fd: unknown = form()) =>
  resendRatingAction('8GXBW5', treeId, shownPosition, fd)

it('sends a kept rating with the same service call and refreshes the round, without redirecting', async () => {
  expect(await resend()).toEqual({ status: 'sent' })
  expect(saveGuestRating).toHaveBeenCalledWith({}, expect.objectContaining({ participantId: 'p1', treeId: TREE_ID, shownPosition: 1, values: { c1: 4 } }))
  expect(revalidatePath).toHaveBeenCalledWith('/runde/8GXBW5', 'layout')
})

it('refuses a kept rating for good when the round ended, the tree is gone or moved, or the guest left', async () => {
  vi.mocked(getRound).mockResolvedValueOnce(round('finished') as never)
  expect(await resend()).toEqual({ status: 'rejected', message: 'Die Runde ist schon beendet.' })
  vi.mocked(saveGuestRating).mockResolvedValueOnce({ ok: false, reason: 'finished' })
  expect(await resend()).toEqual({ status: 'rejected', message: 'Die Runde ist schon beendet.' })

  vi.mocked(getTreeById).mockResolvedValueOnce(null)
  expect(await resend()).toEqual({ status: 'rejected', message: 'Diesen Baum gibt es nicht mehr.' })
  expect(await resend('not-a-uuid')).toEqual({ status: 'rejected', message: 'Diesen Baum gibt es nicht mehr.' })

  vi.mocked(getTreeById).mockResolvedValueOnce({ id: TREE_ID, position: 4 } as never)
  expect(await resend(TREE_ID, 2)).toEqual({
    status: 'rejected',
    message: 'Der Organisator hat die Reihenfolge geändert. Bewerte ihn bitte noch einmal.',
  })
  expect(await resend(TREE_ID, 'x')).toMatchObject({ status: 'rejected' })

  vi.mocked(getCurrentParticipant).mockResolvedValueOnce(null)
  expect(await resend()).toEqual({ status: 'rejected', message: 'Du bist in dieser Runde nicht mehr angemeldet.' })

  vi.mocked(getRound).mockResolvedValueOnce(null)
  expect(await resend()).toEqual({ status: 'rejected', message: 'Diese Runde gibt es nicht mehr.' })

  const fd = new FormData()
  fd.set('c_c1', '')
  expect(await resend(TREE_ID, 1, fd)).toEqual({ status: 'rejected', message: 'Bei Geschmack fehlen noch Sterne.' })
  expect(await resend(TREE_ID, 1, 'c_c1=4')).toMatchObject({ status: 'rejected' })

  expect(saveGuestRating).toHaveBeenCalledTimes(1)
  expect(revalidatePath).not.toHaveBeenCalled()
})

it('keeps a kept rating for later while the round is paused or the database fails', async () => {
  vi.mocked(getRound).mockResolvedValueOnce(round('setup') as never)
  expect(await resend()).toEqual({ status: 'retry' })
  vi.mocked(saveGuestRating).mockResolvedValueOnce({ ok: false, reason: 'paused' })
  expect(await resend()).toEqual({ status: 'retry' })
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.mocked(saveGuestRating).mockRejectedValueOnce(new Error('fetch failed'))
  expect(await resend()).toEqual({ status: 'retry' })
  error.mockRestore()
  expect(revalidatePath).not.toHaveBeenCalled()
})

it('takes the own-tree mark back only from the tree it is on: an old tab leaves it on the new one', async () => {
  vi.mocked(setOwnTree).mockResolvedValue({ ok: true })
  vi.mocked(getOwnTreeId).mockResolvedValue('22222222-2222-4222-8222-222222222222')
  expect(await setOwnTreeAction('8GXBW5', TREE_ID, false)).toBeUndefined()
  expect(setOwnTree).not.toHaveBeenCalled()
  expect(revalidatePath).toHaveBeenCalled()

  vi.mocked(getOwnTreeId).mockResolvedValue(TREE_ID)
  await setOwnTreeAction('8GXBW5', TREE_ID, false)
  expect(setOwnTree).toHaveBeenCalledWith({}, 't1', 'p1', null)
})

it('keeps the stars on the page when the database fails before the save', async () => {
  vi.mocked(getTreeById).mockRejectedValue(new Error('fetch failed'))
  expect(await save()).toEqual({ message: expect.stringContaining('Speichern hat nicht geklappt') })
  vi.mocked(getRound).mockRejectedValue(new Error('fetch failed'))
  expect(await save()).toEqual({ message: expect.stringContaining('Speichern hat nicht geklappt') })
  expect(await resendRatingAction('8GXBW5', TREE_ID, 1, form())).toEqual({ status: 'retry' })
})

it('does not add a second guest when someone joins again from an old tab', async () => {
  const fd = new FormData()
  fd.set('name', 'Anna')
  await expect(joinAction('8GXBW5', undefined, fd)).rejects.toThrow('redirect:/runde/8GXBW5')
  expect(joinRound).not.toHaveBeenCalled()
})
