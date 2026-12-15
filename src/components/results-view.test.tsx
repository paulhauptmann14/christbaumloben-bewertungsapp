// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import type { Results, WineResult } from '@/lib/tasting/results'
import type { Review } from '@/lib/tasting/review'
import { ResultsView } from './results-view'

const wine = (position: number, score: number | null, rank: number | null): WineResult => ({
  wineId: `w${position}`,
  position,
  label: `Wein #${position}`,
  name: `Wein ${position}`,
  score,
  rank,
  ratingCount: score === null ? 0 : 2,
  criterionAverages: { c1: score },
  description: null,
})

const results = (wines: WineResult[]): Results => ({ criteria: [{ id: 'c1', name: 'Geschmack', weight: 1 }], wines })

const view = (wines: WineResult[], notes?: Record<string, string[]>) =>
  render(<ResultsView results={results(wines)} status="finished" scale="five" notes={notes} />)

it('marks a shared place as "gleichauf" and leaves clear places alone', () => {
  view([wine(1, 4.5, 1), wine(2, 4, 2), wine(3, 4, 2)])
  const podium = screen.getByRole('list', { name: 'Podest' })
  expect(within(podium).getByText('Platz 1')).toBeInTheDocument()
  expect(within(podium).getAllByText('Platz 2 · gleichauf')).toHaveLength(2)
})

it('writes the place in the list rows as "4." with "gleichauf" only for ties', () => {
  view([wine(1, 5, 1), wine(2, 4.5, 2), wine(3, 4, 3), wine(4, 3, 4), wine(5, 3, 4), wine(6, null, null)])
  const rows = within(screen.getByRole('list', { name: 'Weitere Plätze' })).getAllByRole('listitem')
  expect(rows).toHaveLength(3)
  expect(rows[0]).toHaveTextContent('Platz 4.gleichauf')
  expect(rows[1]).toHaveTextContent('Platz 4.gleichauf')
  expect(rows[2]).toHaveTextContent('–')
  expect(within(rows[2]).queryByText('gleichauf')).not.toBeInTheDocument()
})

it('captions the criteria table with what its columns are', () => {
  view([wine(1, 4, 1), wine(2, 3, 2)])
  expect(screen.getByRole('table', { name: 'Sterne je Kriterium (Ø), Spalten = Weinnummer' })).toBeInTheDocument()
})

it('says that notes are shown without names', () => {
  view([wine(1, 4, 1)], { w1: ['Pfirsich'] })
  const notes = screen.getByRole('region', { name: 'Notizen' })
  expect(within(notes).getByText('Ohne Namen, wie geschrieben.')).toBeInTheDocument()
})

it('shows the description under the name of a wine', () => {
  view([{ ...wine(1, 4.5, 1), description: 'Dicht & gerade' }, wine(2, 4, 2)])
  const podium = screen.getByRole('list', { name: 'Podest' })
  expect(within(podium).getByText('Dicht & gerade')).toBeInTheDocument()
  expect(within(podium).getAllByText(/gerade/)).toHaveLength(1)
})

it('renders the review between ranking and notes', () => {
  const review: Review = {
    personal: { rows: [{ position: 1, name: 'Wein 1', mine: 5, others: null }], favorite: { name: 'Wein 1', groupRank: 1 }, above: null, below: null },
    controversial: null,
    consensus: null,
  }
  const wines = [wine(1, 5, 1), wine(2, 4.5, 2), wine(3, 4, 3), wine(4, 3, 4)]
  render(<ResultsView results={results(wines)} status="finished" scale="five" notes={{ w1: ['Pfirsich'] }} review={review} />)
  const list = screen.getByRole('list', { name: 'Weitere Plätze' })
  const summary = screen.getByText('Dein Rückblick')
  const heading = screen.getByRole('heading', { name: 'Notizen' })
  const before = (a: Node, b: Node) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
  expect(before(list, summary)).toBe(true)
  expect(before(summary, heading)).toBe(true)
})

it('shows no review summary without a review', () => {
  view([wine(1, 5, 1), wine(2, 4, 2)])
  expect(screen.queryByText(/Rückblick/)).not.toBeInTheDocument()
})
