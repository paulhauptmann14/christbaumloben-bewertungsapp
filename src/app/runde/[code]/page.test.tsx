// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { isAdmin } from '@/lib/auth/admin-session'
import { getCurrentParticipant } from '@/lib/auth/participant-session'
import { requireRound } from '@/lib/data'
import { getTreeListItems } from '@/server/participant-view'
import { countTrees } from '@/server/trees'
import RoundPage from './page'

vi.mock('next/navigation', () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`redirect:${url}`)
  }),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/runde/8GXBW5',
}))
vi.mock('./actions', () => ({ joinAction: vi.fn() }))
vi.mock('@/db/supabase', () => ({ getSupabase: () => ({}) }))
vi.mock('@/lib/data', () => ({ requireRound: vi.fn(), getRound: vi.fn() }))
vi.mock('@/lib/auth/admin-session', () => ({ isAdmin: vi.fn() }))
vi.mock('@/lib/auth/participant-session', () => ({ getCurrentParticipant: vi.fn() }))
vi.mock('@/server/participant-view', () => ({ getTreeListItems: vi.fn() }))
vi.mock('@/server/trees', () => ({ countTrees: vi.fn() }))
vi.mock('@/components/admin/status-control', () => ({ StatusControl: () => <div>status-control</div> }))
vi.mock('@/components/auto-refresh', () => ({ AutoRefresh: () => null }))

const round = (status: string) => ({ id: 't1', code: '8GXBW5', name: 'Runde', description: null, status })
const item = (position: number) => ({
  position,
  title: `Baum #${position}`,
  facts: null,
  description: null,
  photoUrl: null,
  state: 'open' as const,
  href: `/runde/8GXBW5/baum/${position}`,
})
const open = async () => render(await RoundPage({ params: Promise.resolve({ code: '8GXBW5' }), searchParams: Promise.resolve({}) }))
const EMPTY = "Noch kein Baum eingetragen – sobald ihr beim ersten Baum seid, geht's los."

function setup(status: 'setup' | 'active', admin: boolean, trees: number) {
  vi.mocked(requireRound).mockResolvedValue(round(status) as never)
  vi.mocked(isAdmin).mockResolvedValue(admin)
  vi.mocked(getCurrentParticipant).mockResolvedValue({ id: 'p1', name: 'Anna' })
  vi.mocked(countTrees).mockResolvedValue(trees)
  vi.mocked(getTreeListItems).mockResolvedValue(Array.from({ length: trees }, (_, i) => item(i + 1)))
}
const addLink = () => screen.queryByRole('link', { name: 'Baum hinzufügen' })

beforeEach(() => {
  vi.clearAllMocks()
})

it('shows the host the add-tree button while the round runs', async () => {
  setup('active', true, 2)
  await open()
  expect(addLink()).toHaveAttribute('href', '/runde/8GXBW5/baum/neu')
})

it('shows the host the add-tree button in the preparation, too', async () => {
  setup('setup', true, 0)
  await open()
  expect(addLink()).toHaveAttribute('href', '/runde/8GXBW5/baum/neu')
})

it('hides the add-tree button from guests', async () => {
  for (const status of ['setup', 'active'] as const) {
    setup(status, false, 2)
    const { unmount } = await open()
    expect(addLink(), status).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /baum\/neu/ })).not.toBeInTheDocument()
    unmount()
  }
})

it('tells guests that no tree is entered yet, while the round runs and in the preparation', async () => {
  for (const status of ['setup', 'active'] as const) {
    setup(status, false, 0)
    const { unmount } = await open()
    expect(screen.getByText(EMPTY), status).toBeInTheDocument()
    expect(addLink(), status).not.toBeInTheDocument()
    unmount()
  }
})
