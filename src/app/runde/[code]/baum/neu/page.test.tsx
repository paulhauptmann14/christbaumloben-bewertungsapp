// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { getCurrentParticipant } from '@/lib/auth/participant-session'
import { getAdminRound } from '@/lib/data'
import { countTrees } from '@/server/trees'
import NewTreePage from './page'

vi.mock('next/navigation', () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`redirect:${url}`)
  }),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}))
vi.mock('@/db/supabase', () => ({ getSupabase: () => ({}) }))
vi.mock('@/lib/data', () => ({ getAdminRound: vi.fn() }))
vi.mock('@/lib/auth/participant-session', () => ({ getCurrentParticipant: vi.fn() }))
vi.mock('@/server/trees', () => ({ countTrees: vi.fn() }))
vi.mock('@/app/runde/[code]/admin/actions', () => ({
  addTreeAction: vi.fn(),
  createPhotoUploadAction: vi.fn(),
  confirmPhotoAction: vi.fn(),
  deletePhotoAction: vi.fn(),
}))

const round = (status = 'active') => ({ id: 't1', code: '8GXBW5', name: 'Runde', status })
const open = async () => render(await NewTreePage({ params: Promise.resolve({ code: '8GXBW5' }) }))

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getAdminRound).mockResolvedValue(round() as never)
  vi.mocked(getCurrentParticipant).mockResolvedValue({ id: 'p1', name: 'Anna' })
  vi.mocked(countTrees).mockResolvedValue(2)
})

it('checks admin access itself and shows the tree form', async () => {
  await open()
  expect(getAdminRound).toHaveBeenCalledWith('8GXBW5')
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Baum #3 hinzufügen')
  expect(screen.getByLabelText(/Baumbesitzer/)).toBeInTheDocument()
  expect(screen.getByLabelText('Baumart')).toBeInTheDocument()
  expect(screen.getByLabelText('Höhe in cm')).toBeInTheDocument()
  expect(screen.getByLabelText('Beschreibung')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /Alle Bäume/ })).toHaveAttribute('href', '/runde/8GXBW5')
})

it('renders nothing without admin access (the check redirects or 404s)', async () => {
  vi.mocked(getAdminRound).mockRejectedValue(new Error('redirect:/manage'))
  await expect(open()).rejects.toThrow('redirect:/manage')
  expect(countTrees).not.toHaveBeenCalled()
})

it('sends the host back to the list once the round is finished', async () => {
  vi.mocked(getAdminRound).mockResolvedValue(round('finished') as never)
  await expect(open()).rejects.toThrow('redirect:/runde/8GXBW5')
})
