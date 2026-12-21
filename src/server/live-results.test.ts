import { beforeEach, expect, it, vi } from 'vitest'
import { forgetLiveResults, LIVE_RESULTS_MS, loadRoundResults } from './live-results'
import { loadResultsWithInput } from './results-data'

vi.mock('./results-data', () => ({ loadResultsWithInput: vi.fn() }))
const sb = {} as never
const round = (status: string) => ({ id: 'r1', code: '8GXBW5', status }) as never

beforeEach(() => {
  forgetLiveResults('8GXBW5')
  vi.mocked(loadResultsWithInput).mockReset().mockImplementation(async () => ({ input: {}, results: {} }) as never)
})

it('loads a running round once for everybody who looks at the same moment', async () => {
  const [a, b] = await Promise.all([loadRoundResults(sb, round('active'), () => 0), loadRoundResults(sb, round('active'), () => 10)])
  expect(a).toBe(b)
  expect(loadResultsWithInput).toHaveBeenCalledTimes(1)
  await loadRoundResults(sb, round('active'), () => LIVE_RESULTS_MS)
  expect(loadResultsWithInput).toHaveBeenCalledTimes(2)
})

it('is fresh right after a change, and always once the round is over', async () => {
  await loadRoundResults(sb, round('active'), () => 0)
  forgetLiveResults('8GXBW5')
  await loadRoundResults(sb, round('active'), () => 1)
  await loadRoundResults(sb, round('finished'), () => 1)
  await loadRoundResults(sb, round('finished'), () => 1)
  expect(loadResultsWithInput).toHaveBeenCalledTimes(4)
})

it('does not remember a failure', async () => {
  vi.mocked(loadResultsWithInput).mockRejectedValueOnce(new Error('fetch failed'))
  await expect(loadRoundResults(sb, round('active'), () => 0)).rejects.toThrow()
  await expect(loadRoundResults(sb, round('active'), () => 0)).resolves.toBeDefined()
})
