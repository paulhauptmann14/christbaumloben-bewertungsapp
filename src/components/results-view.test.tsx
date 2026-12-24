// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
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
    personal: { rows: [{ position: 1, name: 'Baum 1', mine: 5, others: null }], favorite: { name: 'Baum 1', groupRank: 1 }, above: null, below: null, ownTree: null, visitedAll: null },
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

const bonusTree = (position: number, base: number, bonus: number, rank: number): TreeResult => ({
  ...tree(position, base + bonus, rank),
  baseScore: base,
  bonus,
})
const bonusResults = (trees: TreeResult[]): Results => ({
  criteria: [
    { id: 'c1', name: 'Geschmack', weight: 1, bonus: false },
    { id: 'c2', name: 'Krippe', weight: 1, bonus: true },
  ],
  hasBonus: true,
  trees,
})

it('shows the breakdown only for trees with bonus points in a round with bonus criteria', () => {
  render(<ResultsView results={bonusResults([bonusTree(1, 4.3, 0.6, 1), bonusTree(2, 4, 0, 2)])} status="finished" scale="five" />)
  const podium = screen.getByRole('list', { name: 'Podest' })
  expect(within(podium).getAllByText(/ \+ .* Zusatz$/)).toHaveLength(1)
  expect(within(podium).getByText('4,3 + 0,6 Zusatz')).toBeInTheDocument()
  expect(within(podium).getByText('4,9')).toBeInTheDocument()
})

it('marks bonus criteria in the table', () => {
  render(<ResultsView results={bonusResults([bonusTree(1, 4.3, 0.6, 1)])} status="finished" scale="five" />)
  const row = screen.getByRole('rowheader', { name: /Krippe/ })
  expect(row).toHaveTextContent('Zusatz')
  expect(screen.getByRole('rowheader', { name: 'Geschmack' })).not.toHaveTextContent('Zusatz')
  expect(screen.getByRole('rowheader', { name: 'Note (inkl. Zusatz)' })).toBeInTheDocument()
})

it('looks as before in rounds without bonus criteria', () => {
  view([tree(1, 4.5, 1), tree(2, 4, 2)])
  expect(screen.queryByText(/Zusatz/)).not.toBeInTheDocument()
  expect(screen.getAllByText('von 5').length).toBeGreaterThan(0)
  expect(screen.getByRole('rowheader', { name: 'Note (von 5)' })).toBeInTheDocument()
})

const drinks = {
  trees: [{ position: 1, name: 'Baum 1', beer: 3, schnaps: 1.5, beerNames: [], schnapsNames: [] }],
  total: { beer: 23, schnaps: 9 },
  mine: { beer: 4, schnaps: 2 },
}

it('shows the drink summary once finished, never while running', () => {
  const { unmount } = render(<ResultsView results={results([tree(1, 4, 1)])} status="finished" scale="five" drinks={drinks} />)
  const region = screen.getByRole('region', { name: 'Zurechnungsfähigkeit' })
  expect(within(region).getByText('Zusammen: 23 Bier · 9 Schnaps')).toBeInTheDocument()
  expect(within(region).getByText('Du: 4 Bier · 2 Schnaps')).toBeInTheDocument()
  expect(region).toHaveTextContent('Baum #1 · Baum 1 – im Schnitt 3,0 Bier · 1,5 Schnaps')
  unmount()
  render(<ResultsView results={results([tree(1, 4, 1)])} status="active" scale="five" drinks={drinks} />)
  expect(screen.queryByRole('region', { name: 'Zurechnungsfähigkeit' })).not.toBeInTheDocument()
})

it('leaves out the own line and a missing kind of drink', () => {
  render(
    <ResultsView
      results={results([tree(1, 4, 1)])}
      status="finished"
      scale="five"
      drinks={{ trees: [{ position: 1, name: 'Baum 1', beer: 2, schnaps: null, beerNames: [], schnapsNames: [] }], total: { beer: 2, schnaps: 0 }, mine: null }}
    />,
  )
  const region = screen.getByRole('region', { name: 'Zurechnungsfähigkeit' })
  expect(region).not.toHaveTextContent('Du:')
  expect(region).toHaveTextContent('im Schnitt 2,0 Bier')
  expect(region).not.toHaveTextContent('2,0 Bier ·')
})

it('offers a Steckbrief for every tree once finished, and none before', () => {
  const trees = [tree(1, 5, 1), tree(2, 4.5, 2), tree(3, 4, 3), tree(4, null, null)]
  const { unmount } = render(<ResultsView results={results(trees)} status="finished" scale="five" treeCardCode="8GXBW5" />)
  expect(screen.getAllByRole('button', { name: /^Steckbrief teilen – / })).toHaveLength(4)
  expect(screen.getByRole('button', { name: 'Steckbrief teilen – Baum 4' })).toBeInTheDocument()
  unmount()
  render(<ResultsView results={results(trees)} status="active" scale="five" treeCardCode="8GXBW5" />)
  expect(screen.queryByRole('button', { name: /Steckbrief/ })).not.toBeInTheDocument()
})

it('shows "Zahlen & Diagramme" only once finished', () => {
  // jsdom has none; the charts themselves stay unloaded here
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} })
  const stats = {
    guestTitles: [{ key: 'strictest' as const, title: 'Strengster Juror', names: ['Anna'], value: 2 }],
    treeTitles: [],
    ratingCount: 2,
    starDistribution: [],
    criterionAverages: [],
    treeRanges: [],
    drinksTimeline: null,
  }
  const { unmount } = render(<ResultsView results={results([tree(1, 4, 1)])} status="active" scale="five" stats={stats} />)
  expect(screen.queryByRole('region', { name: 'Zahlen & Diagramme' })).not.toBeInTheDocument()
  unmount()
  render(<ResultsView results={results([tree(1, 4, 1)])} status="finished" scale="five" stats={stats} />)
  expect(screen.getByRole('region', { name: 'Zahlen & Diagramme' })).toHaveTextContent('Anna')
})

it('shows the photo of every tree after the podium, and a tap opens all of its photos', async () => {
  // jsdom has neither modal dialogs nor layout
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '')
  }
  Element.prototype.scrollTo = vi.fn() as unknown as typeof Element.prototype.scrollTo
  const photo = (id: string) => ({ id, url: `https://x.supabase.co/sign/${id}.jpg` })
  const trees = [tree(1, 5, 1), tree(2, 4.5, 2), tree(3, 4, 3), tree(4, 3.5, 4), tree(5, 3, 5), tree(6, null, null)]
  render(
    <ResultsView
      results={results(trees)}
      status="finished"
      scale="five"
      photos={{ w4: [photo('4a'), photo('4b')], w6: [photo('6a')] }}
      thumbs={{ w4: 'https://x.supabase.co/sign/4a-thumb.jpg' }}
    />,
  )
  const rows = within(screen.getByRole('list', { name: 'Weitere Plätze' })).getAllByRole('listitem')
  // The small version where there is one, the photo itself otherwise
  expect(rows[0].querySelector('img')).toHaveAttribute('src', 'https://x.supabase.co/sign/4a-thumb.jpg')
  expect(rows[2].querySelector('img')).toHaveAttribute('src', 'https://x.supabase.co/sign/6a.jpg')
  expect(within(rows[2]).getByRole('button', { name: 'Baum 6 vergrößern' })).toBeInTheDocument()
  // No photo: the ring with the tree number stays
  expect(within(rows[1]).queryByRole('button', { name: /vergrößern/ })).toBeNull()
  expect(within(rows[1]).getByText('5', { selector: 'span' })).toBeInTheDocument()

  fireEvent.click(within(rows[0]).getByRole('button', { name: '2 Fotos von Baum 4 vergrößern' }))
  const dialog = screen.getByRole('dialog', { name: 'Fotos von Baum 4' })
  expect(within(dialog).getAllByRole('img').map((img) => img.getAttribute('src'))).toEqual([photo('4a').url, photo('4b').url])
})
