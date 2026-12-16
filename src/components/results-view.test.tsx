// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import type { Results, TreeResult } from '@/lib/runde/results'
import type { Review } from '@/lib/runde/review'
import { ResultsView } from './results-view'

const tree = (position: number, score: number | null, rank: number | null): TreeResult => ({
  treeId: `w${position}`,
  position,
  label: `Baum #${position}`,
  name: `Baum ${position}`,
  score,
  baseScore: null,
  bonus: null,
  rank,
  ratingCount: score === null ? 0 : 2,
  criterionAverages: { c1: score },
  description: null,
})

const results = (trees: TreeResult[]): Results => ({ criteria: [{ id: 'c1', name: 'Geschmack', weight: 1, bonus: false }], hasBonus: false, trees })

const view = (trees: TreeResult[], praise?: Record<string, string[]>) =>
  render(<ResultsView results={results(trees)} status="finished" scale="five" praise={praise} />)

it('marks a shared place as "gleichauf" and leaves clear places alone', () => {
  view([tree(1, 4.5, 1), tree(2, 4, 2), tree(3, 4, 2)])
  const podium = screen.getByRole('list', { name: 'Podest' })
  expect(within(podium).getByText('Platz 1')).toBeInTheDocument()
  expect(within(podium).getAllByText('Platz 2 · gleichauf')).toHaveLength(2)
})

it('writes the place in the list rows as "4." with "gleichauf" only for ties', () => {
  view([tree(1, 5, 1), tree(2, 4.5, 2), tree(3, 4, 3), tree(4, 3, 4), tree(5, 3, 4), tree(6, null, null)])
  const rows = within(screen.getByRole('list', { name: 'Weitere Plätze' })).getAllByRole('listitem')
  expect(rows).toHaveLength(3)
  expect(rows[0]).toHaveTextContent('Platz 4.gleichauf')
  expect(rows[1]).toHaveTextContent('Platz 4.gleichauf')
  expect(rows[2]).toHaveTextContent('–')
  expect(within(rows[2]).queryByText('gleichauf')).not.toBeInTheDocument()
})

it('captions the criteria table with what its columns are', () => {
  view([tree(1, 4, 1), tree(2, 3, 2)])
  expect(screen.getByRole('table', { name: 'Sterne je Kriterium (Ø), Spalten = Baumnummer' })).toBeInTheDocument()
})

it('says that praise are shown without names', () => {
  view([tree(1, 4, 1)], { w1: ['Pfirsich'] })
  const praise = screen.getByRole('region', { name: 'Lob' })
  expect(within(praise).getByText('Ohne Namen, wie geschrieben.')).toBeInTheDocument()
})

it('shows the description under the name of a tree', () => {
  view([{ ...tree(1, 4.5, 1), description: 'Dicht & gerade' }, tree(2, 4, 2)])
  const podium = screen.getByRole('list', { name: 'Podest' })
  expect(within(podium).getByText('Dicht & gerade')).toBeInTheDocument()
  expect(within(podium).getAllByText(/gerade/)).toHaveLength(1)
})

it('renders the review between ranking and praise', () => {
  const review: Review = {
    personal: { rows: [{ position: 1, name: 'Baum 1', mine: 5, others: null }], favorite: { name: 'Baum 1', groupRank: 1 }, above: null, below: null },
    controversial: null,
    consensus: null,
  }
  const trees = [tree(1, 5, 1), tree(2, 4.5, 2), tree(3, 4, 3), tree(4, 3, 4)]
  render(<ResultsView results={results(trees)} status="finished" scale="five" praise={{ w1: ['Pfirsich'] }} review={review} />)
  const list = screen.getByRole('list', { name: 'Weitere Plätze' })
  const summary = screen.getByText('Dein Rückblick')
  const heading = screen.getByRole('heading', { name: 'Lob' })
  const before = (a: Node, b: Node) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
  expect(before(list, summary)).toBe(true)
  expect(before(summary, heading)).toBe(true)
})

it('shows no review summary without a review', () => {
  view([tree(1, 5, 1), tree(2, 4, 2)])
  expect(screen.queryByText(/Rückblick/)).not.toBeInTheDocument()
})

const awardResults = (): Results => ({
  criteria: [
    { id: 'c1', name: 'Schmuck', weight: 1, bonus: false },
    { id: 'c2', name: 'Gesamteindruck', weight: 1, bonus: false },
  ],
  hasBonus: false,
  trees: [
    { ...tree(1, 4.5, 1), criterionAverages: { c1: 4.25, c2: 5 } },
    { ...tree(2, 4, 2), criterionAverages: { c1: 3, c2: 4 } },
  ],
})

it('shows the podium under "Schönster Baum" and special awards with a decimal comma once finished', () => {
  render(<ResultsView results={awardResults()} status="finished" scale="five" />)
  expect(screen.getByRole('heading', { name: 'Schönster Baum' })).toBeInTheDocument()
  const awards = screen.getByRole('region', { name: 'Sonderpreise' })
  expect(within(awards).getByText('Schönster Schmuck')).toBeInTheDocument()
  expect(within(awards).getByText('Baum 1')).toBeInTheDocument()
  expect(awards).toHaveTextContent('Ø 4,3')
  expect(within(awards).queryByText(/Gesamteindruck/)).not.toBeInTheDocument()
})

it('keeps the special awards back while the round runs', () => {
  render(<ResultsView results={awardResults()} status="active" scale="five" />)
  expect(screen.queryByRole('region', { name: 'Sonderpreise' })).not.toBeInTheDocument()
})

it('joins tied award winners and shows no praise section without praise', () => {
  const r = awardResults()
  r.trees[1].criterionAverages.c1 = 4.25
  render(<ResultsView results={r} status="finished" scale="five" praise={{ w1: [] }} />)
  expect(screen.getByRole('region', { name: 'Sonderpreise' })).toHaveTextContent('Baum 1 und Baum 2')
  expect(screen.queryByRole('region', { name: 'Lob' })).not.toBeInTheDocument()
})
