// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { getAdminRound } from '@/lib/data'
import { computeResults } from '@/lib/runde/results'
import { loadResults } from '@/server/results-data'
import { titlePhotoUrls } from '@/server/tree-photos'
import CertificatesPage from './page'

vi.mock('@/db/supabase', () => ({ getSupabase: () => ({}) }))
vi.mock('@/lib/data', () => ({ getAdminRound: vi.fn() }))
vi.mock('@/server/logo', () => ({ roundLogoUrl: vi.fn().mockResolvedValue(null) }))
vi.mock('@/server/results-data', () => ({ loadResults: vi.fn() }))
vi.mock('@/server/tree-photos', () => ({ titlePhotoUrls: vi.fn() }))

beforeEach(() => {
  vi.mocked(getAdminRound).mockResolvedValue({
    id: 'r1',
    code: '8GXBW5',
    name: 'Christbaumloben bei Paul',
    status: 'finished',
    scale: 'five',
    createdAt: new Date('2026-12-20T18:00:00Z'),
  } as never)
  vi.mocked(loadResults).mockResolvedValue(
    computeResults({
      trees: [
        { id: 'a', position: 1, name: 'Familie Huber', description: null },
        { id: 'b', position: 2, name: 'Omas Baum', description: null },
      ],
      criteria: [{ id: 'c1', name: 'Nadeldichte', position: 1, weight: 1 }],
      ratings: [
        { participantId: 'p1', treeId: 'a', values: { c1: 5 } },
        { participantId: 'p1', treeId: 'b', values: { c1: 3 } },
      ],
    }),
  )
})

it('puts the title photo of the tree on its certificate, and leaves it out where there is none', async () => {
  vi.mocked(titlePhotoUrls).mockResolvedValue({ a: 'https://x.supabase.co/sign/a.jpg' })
  render(await CertificatesPage({ params: Promise.resolve({ code: '8GXBW5' }) }))
  expect(titlePhotoUrls).toHaveBeenCalledWith({}, 'r1')

  const first = screen.getByRole('listitem', { name: '1. Platz: Familie Huber' })
  const photo = within(first).getByRole('img', { name: 'Baum von Familie Huber' })
  expect(photo).toHaveAttribute('src', 'https://x.supabase.co/sign/a.jpg')
  // A lazy photo further down would be missing on paper
  expect(photo).not.toHaveAttribute('loading', 'lazy')

  const second = screen.getByRole('listitem', { name: '2. Platz: Omas Baum' })
  expect(within(second).queryByRole('img')).toBeNull()
  expect(second).toHaveTextContent('Note 3,0')
})
