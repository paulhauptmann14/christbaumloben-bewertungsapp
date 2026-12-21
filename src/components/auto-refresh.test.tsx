// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react'
import { startTransition } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AutoRefresh, RefreshOnReturn } from './auto-refresh'

const { router } = vi.hoisted(() => ({ router: { refresh: vi.fn() } }))
vi.mock('next/navigation', () => ({ useRouter: () => router }))

let online = true
let visibility: DocumentVisibilityState = 'visible'
const probe = vi.fn()
// In steps, so React can render between two refreshes as it does in a browser
const pass = async (ms: number) => {
  for (let left = ms; left > 0 || left === ms; left -= 2_500) await act(() => vi.advanceTimersByTimeAsync(Math.min(left, 2_500)))
}
const show = (state: DocumentVisibilityState) => {
  visibility = state
  document.dispatchEvent(new Event('visibilitychange'))
}

beforeEach(() => {
  vi.useFakeTimers()
  online = true
  visibility = 'visible'
  router.refresh.mockClear()
  probe.mockReset().mockResolvedValue({ ok: true })
  vi.stubGlobal('fetch', probe)
  vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online)
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('refreshes every 5 s while the page is visible', async () => {
  render(<AutoRefresh />)
  await pass(10_000)
  expect(router.refresh).toHaveBeenCalledTimes(2)
  show('hidden')
  await pass(20_000)
  expect(router.refresh).toHaveBeenCalledTimes(2)
})

// Next replaces the page by the browser's error page when a refresh can't reach the server
it('leaves the page alone without network, and goes on once it is back', async () => {
  render(<AutoRefresh />)
  online = false
  await pass(5_000)
  online = true
  probe.mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValueOnce({ ok: false })
  await pass(10_000)
  expect(router.refresh).not.toHaveBeenCalled()
  await pass(5_000)
  expect(router.refresh).toHaveBeenCalledTimes(1)
})

it('does not pile up checks on a slow connection', async () => {
  probe.mockImplementation(
    (_url: string, { signal }: RequestInit) =>
      new Promise((_, reject) => signal!.addEventListener('abort', () => reject(new DOMException('', 'AbortError')))),
  )
  render(<AutoRefresh intervalMs={1000} />)
  await pass(3_500)
  expect(probe).toHaveBeenCalledTimes(1)
  expect(router.refresh).not.toHaveBeenCalled()
})

it('is up to date at once when the guest comes back to the page', async () => {
  render(<AutoRefresh />)
  show('hidden')
  await pass(60_000)
  show('visible')
  await pass(0)
  expect(router.refresh).toHaveBeenCalledTimes(1)
})

it('a finished page only refreshes when someone comes back after a while (photo links expire)', async () => {
  render(<RefreshOnReturn />)
  await pass(60_000)
  show('hidden')
  show('visible')
  await pass(0)
  expect(router.refresh).not.toHaveBeenCalled()
  show('hidden')
  await pass(600_000)
  show('visible')
  await pass(0)
  expect(router.refresh).toHaveBeenCalledTimes(1)
})

it('waits for a slow refresh instead of adding more behind it', async () => {
  router.refresh.mockImplementation(() => startTransition(() => new Promise<void>(() => {})))
  render(<AutoRefresh />)
  await pass(25_000)
  expect(router.refresh).toHaveBeenCalledTimes(1)
  // … but not forever
  await pass(20_000)
  expect(router.refresh).toHaveBeenCalledTimes(2)
  router.refresh.mockReset()
})

it('a finished page tries again once the network is back', async () => {
  render(<RefreshOnReturn />)
  show('hidden')
  await pass(600_000)
  online = false
  show('visible')
  await pass(0)
  expect(router.refresh).not.toHaveBeenCalled()
  online = true
  window.dispatchEvent(new Event('online'))
  await pass(0)
  expect(router.refresh).toHaveBeenCalledTimes(1)
})
