// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { TreeSwipe } from './tree-swipe'
import { UnsavedGuardProvider } from './unsaved-guard'

const { router } = vi.hoisted(() => ({ router: { push: vi.fn(), prefetch: vi.fn() } }))
vi.mock('next/navigation', () => ({ useRouter: () => router }))

beforeEach(() => {
  vi.useFakeTimers()
  router.push.mockClear()
  // Reduced motion: the content jumps to its target, no animation frames to wait for
  window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as never
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

function swipeLeft() {
  const { container } = render(
    <UnsavedGuardProvider>
      <TreeSwipe nextHref="/baum/2">
        <header>Baum</header>
      </TreeSwipe>
    </UnsavedGuardProvider>,
  )
  const el = container.querySelector<HTMLElement>('.tree-swipe')!
  Object.defineProperty(el, 'offsetWidth', { value: 375 })
  for (const [type, x, t] of [['pointerdown', 300, 0], ['pointermove', 200, 30], ['pointermove', 80, 60], ['pointerup', 80, 61]] as const) {
    const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: 100 })
    Object.defineProperties(event, {
      pointerId: { value: 1 },
      isPrimary: { value: true },
      pointerType: { value: 'touch' },
      timeStamp: { value: t },
    })
    fireEvent(el, event)
  }
  return el
}

it('says that the next tree is loading when the network is slow', async () => {
  swipeLeft()
  expect(router.push).toHaveBeenCalledWith('/baum/2')
  expect(screen.queryByText(/lädt/)).toBeNull()
  await act(() => vi.advanceTimersByTimeAsync(400))
  expect(screen.getByText('Der nächste Baum lädt …')).toBeInTheDocument()
})

it('comes back instead of leaving an empty page when there is no network', async () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  const el = swipeLeft()
  await act(() => vi.advanceTimersByTimeAsync(400))
  expect(router.push).not.toHaveBeenCalled()
  expect(el.style.getPropertyValue('--swipe-x')).toBe('0px')
  expect(screen.getByText('Gerade kein Netz. Versuch es gleich nochmal.')).toBeInTheDocument()
})
