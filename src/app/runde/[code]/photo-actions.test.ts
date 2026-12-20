import { beforeEach, describe, expect, it, vi } from 'vitest'
import { revalidatePath } from 'next/cache'
import { isAdmin } from '@/lib/auth/admin-session'
import { getCurrentParticipant } from '@/lib/auth/participant-session'
import { getAdminRound, requireRound } from '@/lib/data'
import { PhotoLimitError, RoundFinishedError } from '@/server/structure'
import { addTreePhoto, createPhotoUpload, deleteTreePhoto } from '@/server/tree-photos'
import { confirmGuestPhotoAction, createGuestPhotoUploadAction, deleteGuestPhotoAction } from './actions'
import { confirmPhotoAction, createPhotoUploadAction, deletePhotoAction } from './admin/actions'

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
vi.mock('@/lib/data', () => ({ requireRound: vi.fn(), getAdminRound: vi.fn() }))
vi.mock('@/lib/env', () => ({ getSessionSecret: () => 'secret' }))
vi.mock('@/lib/auth/admin-session', () => ({ isAdmin: vi.fn(), clearAdminCookie: vi.fn() }))
vi.mock('@/lib/auth/participant-session', () => ({
  getCurrentParticipant: vi.fn(),
  setParticipantCookie: vi.fn(),
  clearParticipantCookie: vi.fn(),
}))
vi.mock('@/server/tree-photos', () => ({ createPhotoUpload: vi.fn(), addTreePhoto: vi.fn(), deleteTreePhoto: vi.fn() }))

const TREE = '11111111-1111-4111-8111-111111111111'
const PHOTO = '22222222-2222-4222-8222-222222222222'
const PATH = `t1/${TREE}/44444444-4444-4444-8444-444444444444.jpg`
const UPLOAD = { path: PATH, token: 'tok', signedUrl: 'https://x/upload' }
const round = (status = 'active') => ({ id: 't1', code: '8GXBW5', status })

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireRound).mockResolvedValue(round() as never)
  vi.mocked(getAdminRound).mockResolvedValue(round() as never)
  vi.mocked(getCurrentParticipant).mockResolvedValue({ id: 'p1', name: 'Anna' })
  vi.mocked(isAdmin).mockResolvedValue(false)
  vi.mocked(createPhotoUpload).mockResolvedValue(UPLOAD)
  vi.mocked(addTreePhoto).mockResolvedValue('photo-id')
  vi.mocked(deleteTreePhoto).mockResolvedValue(true)
})

describe('guest photo actions', () => {
  it('hand out an upload URL and store the photo as the guest’s', async () => {
    expect(await createGuestPhotoUploadAction('8GXBW5', TREE)).toEqual({ ok: true, ...UPLOAD })
    expect(createPhotoUpload).toHaveBeenCalledWith({}, 't1', TREE)
    expect(await confirmGuestPhotoAction('8GXBW5', TREE, PATH)).toEqual({ ok: true })
    expect(addTreePhoto).toHaveBeenCalledWith({}, 't1', TREE, 'p1', PATH)
    expect(revalidatePath).toHaveBeenCalledWith('/runde/8GXBW5', 'layout')
  })

  it('need a seat in the round', async () => {
    vi.mocked(getCurrentParticipant).mockResolvedValue(null)
    expect(await createGuestPhotoUploadAction('8GXBW5', TREE)).toMatchObject({ ok: false })
    expect(await confirmGuestPhotoAction('8GXBW5', TREE, PATH)).toMatchObject({ message: expect.any(String) })
    expect(await deleteGuestPhotoAction('8GXBW5', PHOTO)).toMatchObject({ message: expect.any(String) })
    expect(createPhotoUpload).not.toHaveBeenCalled()
    expect(addTreePhoto).not.toHaveBeenCalled()
    expect(deleteTreePhoto).not.toHaveBeenCalled()
  })

  it('refuse uploads once the round is finished, without signing anything', async () => {
    vi.mocked(requireRound).mockResolvedValue(round('finished') as never)
    expect(await createGuestPhotoUploadAction('8GXBW5', TREE)).toEqual({
      ok: false,
      message: 'Die Runde ist beendet. Neue Fotos gehen nicht mehr.',
    })
    expect(createPhotoUpload).not.toHaveBeenCalled()
  })

  it('say so when the tree is full – early, and when another upload won the last slot', async () => {
    vi.mocked(createPhotoUpload).mockRejectedValue(new PhotoLimitError())
    expect(await createGuestPhotoUploadAction('8GXBW5', TREE)).toEqual({ ok: false, message: 'Dieser Baum hat schon 3 Fotos.' })
    vi.mocked(addTreePhoto).mockRejectedValue(new PhotoLimitError())
    expect(await confirmGuestPhotoAction('8GXBW5', TREE, PATH)).toEqual({ message: 'Dieser Baum hat schon 3 Fotos.' })
    vi.mocked(addTreePhoto).mockRejectedValue(new RoundFinishedError())
    expect(await confirmGuestPhotoAction('8GXBW5', TREE, PATH)).toEqual({ message: 'Die Runde ist beendet. Neue Fotos gehen nicht mehr.' })
    vi.mocked(addTreePhoto).mockRejectedValue(new Error('storage down'))
    expect(await confirmGuestPhotoAction('8GXBW5', TREE, PATH)).toEqual({
      message: 'Das Foto konnte nicht hochgeladen werden. Versuch es noch einmal.',
    })
  })

  it('check the IDs bound by the client', async () => {
    expect(await createGuestPhotoUploadAction('8GXBW5', 'nope')).toMatchObject({ ok: false })
    expect(await confirmGuestPhotoAction('8GXBW5', 'nope', PATH)).toMatchObject({ message: expect.any(String) })
    expect(await confirmGuestPhotoAction('8GXBW5', TREE, 42 as never)).toMatchObject({ message: expect.any(String) })
    expect(await deleteGuestPhotoAction('8GXBW5', '1 or 1=1')).toMatchObject({ message: expect.any(String) })
    expect(createPhotoUpload).not.toHaveBeenCalled()
    expect(addTreePhoto).not.toHaveBeenCalled()
    expect(deleteTreePhoto).not.toHaveBeenCalled()
  })

  it('let a guest delete only as themselves, the organizer any photo', async () => {
    expect(await deleteGuestPhotoAction('8GXBW5', PHOTO)).toEqual({ ok: true })
    expect(deleteTreePhoto).toHaveBeenLastCalledWith({}, 't1', PHOTO, { participantId: 'p1' })
    vi.mocked(isAdmin).mockResolvedValue(true)
    await deleteGuestPhotoAction('8GXBW5', PHOTO)
    expect(deleteTreePhoto).toHaveBeenLastCalledWith({}, 't1', PHOTO, { admin: true })
  })

  it('tell the guest when the photo is not theirs or already gone', async () => {
    vi.mocked(deleteTreePhoto).mockResolvedValue(false)
    expect(await deleteGuestPhotoAction('8GXBW5', PHOTO)).toEqual({ message: 'Dieses Foto gibt es nicht mehr.' })
  })
})

describe('organizer photo actions', () => {
  it('check admin access first and store organizer photos', async () => {
    expect(await createPhotoUploadAction('8GXBW5', TREE)).toEqual({ ok: true, ...UPLOAD })
    expect(await confirmPhotoAction('8GXBW5', TREE, PATH)).toEqual({ ok: true })
    expect(addTreePhoto).toHaveBeenCalledWith({}, 't1', TREE, null, PATH)
    expect(await deletePhotoAction('8GXBW5', PHOTO)).toEqual({ ok: true })
    expect(deleteTreePhoto).toHaveBeenCalledWith({}, 't1', PHOTO, { admin: true })
    expect(getAdminRound).toHaveBeenCalledTimes(3)
  })

  it('do nothing without admin access', async () => {
    vi.mocked(getAdminRound).mockRejectedValue(new Error('redirect'))
    await expect(createPhotoUploadAction('8GXBW5', TREE)).rejects.toThrow('redirect')
    await expect(confirmPhotoAction('8GXBW5', TREE, PATH)).rejects.toThrow('redirect')
    await expect(deletePhotoAction('8GXBW5', PHOTO)).rejects.toThrow('redirect')
    expect(createPhotoUpload).not.toHaveBeenCalled()
    expect(addTreePhoto).not.toHaveBeenCalled()
    expect(deleteTreePhoto).not.toHaveBeenCalled()
  })

  it('may delete after the end, but not add', async () => {
    vi.mocked(getAdminRound).mockResolvedValue(round('finished') as never)
    expect(await createPhotoUploadAction('8GXBW5', TREE)).toMatchObject({ ok: false })
    expect(await deletePhotoAction('8GXBW5', PHOTO)).toEqual({ ok: true })
  })
})
