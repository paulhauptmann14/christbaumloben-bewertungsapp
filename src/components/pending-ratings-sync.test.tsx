// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import { resendRatingAction } from '@/app/runde/[code]/actions'
import { pendingKey, PENDING_MAX_AGE_MS, serializeQueue, type PendingRating } from '@/lib/runde/pending-ratings'
import { withOfflineBuffer } from './offline-rating-action'
import { dropPending } from './pending-ratings'
import { PendingRatingsSync } from './pending-ratings-sync'

const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))
vi.mock('@/app/runde/[code]/actions', () => ({ resendRatingAction: vi.fn() }))

const CODE = '8GXBW5'
const TREE_A = '11111111-1111-4111-8111-111111111111'
const TREE_B = '22222222-2222-4222-8222-222222222222'
const entry = (treeId: string, position: number, savedAt = Date.now()): PendingRating => ({
  treeId,
  position,
  fields: [['c_c1', '4']],
  savedAt,
})
const queue = (...entries: PendingRating[]) => localStorage.setItem(pendingKey(CODE), serializeQueue(entries))
const stored = () => localStorage.getItem(pendingKey(CODE))

let online = true

beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
  online = true
  vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online)
  vi.mocked(resendRatingAction).mockResolvedValue({ status: 'sent' })
})

afterEach(() => vi.restoreAllMocks())

it('shows nothing and sends nothing while the queue is empty', async () => {
  const { container } = render(<PendingRatingsSync code={CODE} />)
  await act(() => new Promise((r) => setTimeout(r, 10)))
  expect(container.textContent).toBe('')
  // The live region is there from the start, so screen readers hear what comes later
  expect(screen.getByRole('status')).toBeEmptyDOMElement()
  expect(resendRatingAction).not.toHaveBeenCalled()
})

it('sends kept ratings on load, removes them and says so', async () => {
  queue(entry(TREE_A, 2))
  render(<PendingRatingsSync code={CODE} />)
  expect(await screen.findByText('Bewertung von Baum #2 gesendet.')).toBeInTheDocument()
  expect(resendRatingAction).toHaveBeenCalledWith(CODE, TREE_A, 2, expect.any(FormData))
  const fd = vi.mocked(resendRatingAction).mock.calls[0][3] as FormData
  expect(fd.get('c_c1')).toBe('4')
  expect(stored()).toBeNull()
  expect(refresh).toHaveBeenCalledTimes(1)
})

it('names the tree when the server refuses a kept rating, and drops it', async () => {
  queue(entry(TREE_A, 3))
  vi.mocked(resendRatingAction).mockResolvedValue({ status: 'rejected', message: 'Die Runde ist schon beendet.' })
  render(<PendingRatingsSync code={CODE} />)
  expect(
    await screen.findByText('Baum #3 konnte nicht gespeichert werden: Die Runde ist schon beendet.'),
  ).toBeInTheDocument()
  expect(stored()).toBeNull()
  expect(refresh).not.toHaveBeenCalled()
})

it('keeps the ratings while there is no network and sends them once it is back', async () => {
  online = false
  queue(entry(TREE_A, 1))
  render(<PendingRatingsSync code={CODE} />)
  await act(() => new Promise((r) => setTimeout(r, 10)))
  expect(resendRatingAction).not.toHaveBeenCalled()
  expect(screen.getByText('Wartet auf Netz: Baum #1')).toBeInTheDocument()

  online = true
  await act(async () => {
    window.dispatchEvent(new Event('online'))
  })
  expect(await screen.findByText('Bewertung von Baum #1 gesendet.')).toBeInTheDocument()
  expect(screen.queryByText(/Wartet auf Netz/)).not.toBeInTheDocument()
})

it('keeps the ratings when the request fails or the server asks to try later', async () => {
  queue(entry(TREE_A, 1), entry(TREE_B, 2))
  vi.mocked(resendRatingAction).mockResolvedValueOnce({ status: 'retry' }).mockRejectedValueOnce(new TypeError('Failed to fetch'))
  render(<PendingRatingsSync code={CODE} />)
  await waitFor(() => expect(resendRatingAction).toHaveBeenCalledTimes(2))
  expect(JSON.parse(stored()!)).toHaveLength(2)
  expect(screen.getByText('Wartet auf Netz: Baum #1, Baum #2')).toBeInTheDocument()

  // Back on the page: the next try
  await act(async () => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await waitFor(() => expect(stored()).toBeNull())
})

it('retries on an interval while ratings are waiting', async () => {
  vi.useFakeTimers()
  try {
    queue(entry(TREE_A, 1))
    vi.mocked(resendRatingAction).mockRejectedValueOnce(new TypeError('Failed to fetch'))
    render(<PendingRatingsSync code={CODE} />)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(resendRatingAction).toHaveBeenCalledTimes(1)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000)
    })
    expect(resendRatingAction).toHaveBeenCalledTimes(2)
    expect(stored()).toBeNull()
  } finally {
    vi.useRealTimers()
  }
})

it('discards ratings older than 24 hours without sending them', async () => {
  queue(entry(TREE_A, 1, Date.now() - PENDING_MAX_AGE_MS - 1000))
  render(<PendingRatingsSync code={CODE} />)
  await waitFor(() => expect(stored()).toBeNull())
  expect(resendRatingAction).not.toHaveBeenCalled()
})

it('leaves the tree of the open form to the form itself', async () => {
  online = false
  queue(entry(TREE_A, 1), entry(TREE_B, 2))
  render(<PendingRatingsSync code={CODE} exceptTreeId={TREE_A} />)
  expect(await screen.findByText('Wartet auf Netz: Baum #2')).toBeInTheDocument()
})

it('does not send an older copy after the guest saved that tree again meanwhile', async () => {
  queue(entry(TREE_A, 2), entry(TREE_B, 3))
  let release!: (v: { status: 'sent' }) => void
  vi.mocked(resendRatingAction).mockImplementationOnce(() => new Promise((r) => (release = r)))
  render(<PendingRatingsSync code={CODE} />)
  await waitFor(() => expect(resendRatingAction).toHaveBeenCalledTimes(1))
  // Saved directly while the first one is on its way: the form drops the kept copy
  act(() => dropPending(CODE, TREE_B))
  await act(async () => release({ status: 'sent' }))
  expect(await screen.findByText('Bewertung von Baum #2 gesendet.')).toBeInTheDocument()
  expect(resendRatingAction).toHaveBeenCalledTimes(1)
})

it('never sends an older copy while a new save of that tree is on its way', async () => {
  let arrive!: () => void
  const target = { code: CODE, treeId: TREE_A, position: 2 }
  const saved = Object.assign(new Error('x'), { digest: 'NEXT_REDIRECT;push;/runde/8GXBW5?saved=2;303;' })
  const save = withOfflineBuffer(() => new Promise((_, reject) => (arrive = () => reject(saved))), target, [])(undefined, new FormData())
  save.catch(() => {})
  queue(entry(TREE_A, 2), entry(TREE_B, 3))
  render(<PendingRatingsSync code={CODE} />)
  expect(await screen.findByText('Bewertung von Baum #3 gesendet.')).toBeInTheDocument()
  expect(resendRatingAction).toHaveBeenCalledTimes(1)
  arrive()
  await expect(save).rejects.toBe(saved)
  expect(stored()).toBeNull()
})

it('keeps a refused rating as a draft, so the guest need not enter it again', async () => {
  vi.mocked(resendRatingAction).mockResolvedValue({ status: 'rejected', message: 'Der Baum hat jetzt eine andere Nummer.' })
  queue({ ...entry(TREE_A, 2), draftKey: `anna:${TREE_A}` })
  render(<PendingRatingsSync code={CODE} />)
  expect(await screen.findByText(/konnte nicht gespeichert werden/)).toBeInTheDocument()
  expect(stored()).toBeNull()
  expect(JSON.parse(localStorage.getItem('cb_rating_drafts')!)).toMatchObject([{ treeId: `anna:${TREE_A}`, fields: { c_c1: '4' } }])
})
