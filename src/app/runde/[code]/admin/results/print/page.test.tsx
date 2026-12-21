// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { getAdminRound } from '@/lib/data'
import type { ResultsInput } from '@/lib/runde/results'
import { computeResults } from '@/lib/runde/results'
import { listParticipantNames } from '@/server/participants'
import { listTreePraise, loadResultsWithInput } from '@/server/results-data'
import PrintPage from './page'

vi.mock('@/db/supabase', () => ({ getSupabase: () => ({}) }))
vi.mock('@/lib/data', () => ({ getAdminRound: vi.fn() }))
vi.mock('@/server/participants', () => ({ listParticipantNames: vi.fn() }))
vi.mock('@/server/results-data', () => ({ loadResultsWithInput: vi.fn(), listTreePraise: vi.fn() }))

const input: ResultsInput = {
  trees: [
    { id: 'a', position: 1, name: 'Familie Huber', description: null },
    { id: 'b', position: 2, name: 'Omas Baum', description: null },
  ],
  criteria: [{ id: 'c1', name: 'Nadeldichte', position: 1, weight: 1 }],
  ratings: [
    { participantId: 'p1', treeId: 'a', values: { c1: 2 } },
    { participantId: 'p1', treeId: 'b', values: { c1: 3 } },
    { participantId: 'p2', treeId: 'a', values: { c1: 5 } },
    { participantId: 'p2', treeId: 'b', values: { c1: 4 } },
  ],
}
const round = (status: string) => ({ id: 'r1', code: '8GXBW5', name: 'Christbaumloben bei Paul', status, createdAt: new Date('2026-12-20T18:00:00Z') })
const open = async () => render(await PrintPage({ params: Promise.resolve({ code: '8GXBW5' }) }))

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(loadResultsWithInput).mockResolvedValue({ input, results: computeResults(input) })
  vi.mocked(listTreePraise).mockResolvedValue({ b: ['Ein Traum'] })
  vi.mocked(listParticipantNames).mockResolvedValue({ p1: 'Anna', p2: 'Ben' })
})

it('checks admin access itself and shows the whole ranking with a print button', async () => {
  vi.mocked(getAdminRound).mockResolvedValue(round('active') as never)
  await open()
  expect(getAdminRound).toHaveBeenCalledWith('8GXBW5')
  const rows = within(screen.getByRole('table')).getAllByRole('row')
  expect(rows).toHaveLength(3)
  expect(rows[1]).toHaveTextContent('11Familie Huber3,523,5')
  expect(screen.getByRole('button', { name: 'Drucken / Als PDF sichern' })).toBeInTheDocument()
  expect(screen.getByText(/Zwischenstand/)).toBeInTheDocument()
})

it('adds the statistics only once the round is finished', async () => {
  vi.mocked(getAdminRound).mockResolvedValue(round('active') as never)
  const { unmount } = await open()
  expect(listParticipantNames).not.toHaveBeenCalled()
  expect(listTreePraise).not.toHaveBeenCalled()
  expect(screen.queryByRole('region', { name: 'Zahlen' })).not.toBeInTheDocument()
  unmount()

  vi.mocked(getAdminRound).mockResolvedValue(round('finished') as never)
  await open()
  const stats = screen.getByRole('region', { name: 'Zahlen' })
  expect(stats).toHaveTextContent('Strengster Juror: Anna')
  expect(stats).toHaveTextContent('Verteilung aller Sterne')
  expect(screen.getByRole('region', { name: 'Lob' })).toHaveTextContent('#2 Omas Baum„Ein Traum“')
})
