// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import type { Stats } from '@/lib/runde/stats'
import { ResultsStats } from './results-stats'

// Recharts measures its box – the charts themselves are left out here
vi.mock('@/components/stats-chart-lazy', () => ({ StatsChart: ({ kind }: { kind: string }) => <div data-testid={`chart-${kind}`} /> }))

const stats: Stats = {
  guestTitles: [
    { key: 'strictest', title: 'Strengster Juror', names: ['Anna', 'Ben'], value: 2.5 },
    { key: 'thirstiest', title: 'Durstigster Gast', names: ['Cleo'], value: 5 },
  ],
  treeTitles: [{ key: 'discussed', title: 'Am meisten diskutiert', trees: [{ position: 1, name: 'Familie Huber' }], value: 4 }],
  ratingCount: 4,
  starDistribution: [1, 2, 3, 4, 5].map((stars) => ({ stars, count: stars })),
  criterionAverages: [{ id: 'c1', name: 'Wuchs', average: 4 }],
  treeRanges: [{ position: 1, name: 'Familie Huber', rank: 1, min: 1, max: 5, mean: 3 }],
  drinksTimeline: null,
}

it('shows the titles with names and each chart as an image with a text summary', () => {
  render(<ResultsStats stats={stats} />)
  const section = screen.getByRole('region', { name: 'Zahlen & Diagramme' })
  const titles = within(section).getByRole('list', { name: 'Titel des Abends' })
  expect(within(titles).getByText('Strengster Juror').closest('li')).toHaveTextContent('Anna und Ben')
  expect(within(titles).getByText('Durstigster Gast').closest('li')).toHaveTextContent('Cleo5 Getränke')
  expect(within(titles).getByText('Am meisten diskutiert').closest('li')).toHaveTextContent('#1 Familie Huber')
  const images = within(section).getAllByRole('img')
  expect(images).toHaveLength(3)
  expect(images[0]).toHaveAccessibleName(/^Verteilung aller Sterne: 1 Stern 1-mal/)
  // No drink counts: no drinks chart
  expect(screen.queryByTestId('chart-drinks')).toBeNull()
})

it('shows the drinks chart when there is a timeline', () => {
  render(<ResultsStats stats={{ ...stats, drinksTimeline: [{ time: 0, beer: 0, schnaps: 0 }, { time: 60_000, beer: 2, schnaps: 1 }] }} />)
  expect(screen.getByTestId('chart-drinks')).toBeTruthy()
  expect(screen.getByRole('img', { name: /^Getränke zusammen/ })).toBeTruthy()
})

it('is left out without complete ratings', () => {
  const { container } = render(<ResultsStats stats={{ ...stats, ratingCount: 0 }} />)
  expect(container).toBeEmptyDOMElement()
})
