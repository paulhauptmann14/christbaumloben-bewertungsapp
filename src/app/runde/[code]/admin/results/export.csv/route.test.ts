import { beforeEach, expect, it, vi } from 'vitest'
import { getAdminRound } from '@/lib/data'
import { loadResultsWithInput } from '@/server/results-data'
import { GET } from './route'

vi.mock('@/db/supabase', () => ({ getSupabase: () => ({}) }))
vi.mock('@/lib/data', () => ({ getAdminRound: vi.fn() }))
vi.mock('@/server/results-data', () => ({ loadResultsWithInput: vi.fn() }))

const request = () =>
  GET(new Request('http://localhost/runde/8GXBW5/admin/results/export.csv'), { params: Promise.resolve({ code: '8GXBW5' }) })

beforeEach(() => {
  vi.mocked(getAdminRound).mockReset()
  vi.mocked(loadResultsWithInput).mockResolvedValue({
    input: { trees: [], criteria: [], ratings: [] },
    results: {
      criteria: [],
      hasBonus: false,
      trees: [{ treeId: 't1', position: 1, label: 'Baum #1', name: 'Fichte', score: 4, baseScore: null, bonus: null, rank: 1, ratingCount: 2, criterionAverages: {}, description: null }],
    },
  } as never)
})

it('checks admin access before loading anything', async () => {
  vi.mocked(getAdminRound).mockRejectedValue(new Error('NEXT_REDIRECT'))
  await expect(request()).rejects.toThrow('NEXT_REDIRECT')
  expect(loadResultsWithInput).not.toHaveBeenCalled()
})

it.each(['setup', 'active', 'finished'])('downloads the results as CSV in every status (%s)', async (status) => {
  vi.mocked(getAdminRound).mockResolvedValue({ id: 'r1', code: '8GXBW5', name: 'Christbaumloben bei Paul', status } as never)
  const res = await request()
  expect(getAdminRound).toHaveBeenCalledWith('8GXBW5')
  expect(res.headers.get('content-type')).toBe('text/csv; charset=utf-8')
  expect(res.headers.get('content-disposition')).toBe('attachment; filename="christbaumloben-bei-paul-ergebnis.csv"')
  expect(res.headers.get('cache-control')).toBe('private, no-store')
  const text = await res.text()
  expect(text.split('\r\n')[1]).toBe('1;1;Fichte;4,00;;2;;;;;')
})
