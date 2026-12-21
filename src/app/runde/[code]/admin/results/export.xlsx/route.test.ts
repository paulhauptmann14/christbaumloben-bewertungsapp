import { unzipSync } from 'fflate'
import { beforeEach, expect, it, vi } from 'vitest'
import { getAdminRound } from '@/lib/data'
import { computeResults } from '@/lib/runde/results'
import { listParticipantNames } from '@/server/participants'
import { listTreePraise, loadResultsWithInput } from '@/server/results-data'
import { GET } from './route'

vi.mock('@/db/supabase', () => ({ getSupabase: () => ({}) }))
vi.mock('@/lib/data', () => ({ getAdminRound: vi.fn() }))
vi.mock('@/server/participants', () => ({ listParticipantNames: vi.fn() }))
vi.mock('@/server/results-data', () => ({ loadResultsWithInput: vi.fn(), listTreePraise: vi.fn() }))

const input = { trees: [{ id: 'a', position: 1, name: 'Huber', description: null }], criteria: [], ratings: [] }
const request = () => GET(new Request('http://localhost/x'), { params: Promise.resolve({ code: '8GXBW5' }) })
const round = (status: string) => ({ id: 'r1', code: '8GXBW5', name: 'Christbaumloben bei Paul', status })

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(loadResultsWithInput).mockResolvedValue({ input, results: computeResults(input) })
  vi.mocked(listTreePraise).mockResolvedValue({})
  vi.mocked(listParticipantNames).mockResolvedValue({})
})

it('checks admin access before loading anything', async () => {
  vi.mocked(getAdminRound).mockRejectedValue(new Error('NEXT_REDIRECT'))
  await expect(request()).rejects.toThrow('NEXT_REDIRECT')
  expect(loadResultsWithInput).not.toHaveBeenCalled()
})

it('downloads an xlsx; praise and names are not even loaded before the end', async () => {
  vi.mocked(getAdminRound).mockResolvedValue(round('active') as never)
  const res = await request()
  expect(res.headers.get('content-disposition')).toBe('attachment; filename="christbaumloben-bei-paul-ergebnis.xlsx"')
  expect(Object.keys(unzipSync(new Uint8Array(await res.arrayBuffer())))).toContain('xl/workbook.xml')
  expect(listTreePraise).not.toHaveBeenCalled()
  expect(listParticipantNames).not.toHaveBeenCalled()
  vi.mocked(getAdminRound).mockResolvedValue(round('finished') as never)
  await request()
  expect(listTreePraise).toHaveBeenCalled()
})
