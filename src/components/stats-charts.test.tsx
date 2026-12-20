// @vitest-environment jsdom
import { beforeAll, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { StatsChart, type StatsChartProps } from './stats-charts'

beforeAll(() => {
  // jsdom has no layout: Recharts' ResponsiveContainer needs a ResizeObserver
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
})

const charts: StatsChartProps[] = [
  { kind: 'stars', data: [1, 2, 3, 4, 5].map((stars) => ({ stars, count: stars })) },
  { kind: 'criteria', data: [{ id: 'c1', name: 'Größe im Verhältnis zum Raum', average: 4.2 }, { id: 'c2', name: 'Schmuck', average: null }] },
  { kind: 'ranges', data: [{ position: 2, name: 'Nordmann', rank: 1, min: 3, max: 5.5, mean: 4.4 }] },
  { kind: 'drinks', data: [{ time: 0, beer: 0, schnaps: 0 }, { time: 60_000, beer: 2, schnaps: 1 }] },
]

it.each(charts)('renders the $kind chart without errors', (chart) => {
  const { container } = render(<StatsChart {...chart} />)
  expect(container.querySelector('[data-slot="chart"]')).not.toBeNull()
})
