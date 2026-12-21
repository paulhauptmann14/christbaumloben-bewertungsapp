// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { StatsChart } from './stats-chart-lazy'

vi.mock('@/components/stats-charts', () => ({ StatsChart: () => <p>Diagramm</p> }))
afterEach(() => vi.unstubAllGlobals())

it('loads the chart library only once the chart comes near the screen', async () => {
  let near!: (entries: { isIntersecting: boolean }[]) => void
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: typeof near) {
        near = callback
      }
      observe() {}
      disconnect() {}
    },
  )
  render(<StatsChart kind="stars" data={[] as never} />)
  await act(async () => near([{ isIntersecting: false }]))
  expect(screen.queryByText('Diagramm')).toBeNull()
  await act(async () => near([{ isIntersecting: true }]))
  expect(await screen.findByText('Diagramm')).toBeInTheDocument()
})
