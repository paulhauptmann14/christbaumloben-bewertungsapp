// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import type { Review } from '@/lib/runde/review'
import type { Scale } from '@/lib/runde/presets'
import { ResultsReview } from './results-review'

const full: Review = {
  personal: {
    rows: [
      { position: 1, name: 'Nordmann', mine: 5, others: 3 },
      { position: 2, name: 'Blaufichte', mine: 2, others: null },
    ],
    favorite: { name: 'Nordmann', groupRank: 2 },
    above: { position: 1, name: 'Nordmann', mine: 5, others: 3 },
    below: { position: 3, name: 'Nobilis', mine: 1, others: 4 },
    ownTree: null,
    visitedAll: null,
  },
  controversial: { position: 1, name: 'Nordmann', min: 1, max: 5 },
  consensus: { position: 3, name: 'Nobilis', min: 4, max: 4 },
}

const show = (review: Review, scale: Scale = 'five') => render(<ResultsReview review={review} scale={scale} />)

it('is closed by default', () => {
  const { container } = show(full)
  expect(container.querySelector('details')).not.toHaveAttribute('open')
  expect(screen.getByText('Dein Rückblick').closest('summary')).not.toBeNull()
})

it('says "alle x" when the rounded min and max are equal', () => {
  show({ personal: null, controversial: null, consensus: { position: 1, name: 'Nobilis', min: 3.31, max: 3.34 } })
  expect(screen.getByText('Nobilis – alle 3,3')).toBeInTheDocument()
})

it('shows favorite, highlights and rows', () => {
  show(full)
  expect(screen.getByText('Dein Favorit: Nordmann – bei allen Platz 2.')).toBeInTheDocument()
  expect(screen.getByText('Nordmann gefiel dir deutlich besser als den anderen.')).toBeInTheDocument()
  expect(screen.getByText('Nobilis gefiel dir deutlich weniger als den anderen.')).toBeInTheDocument()
  const table = screen.getByRole('table')
  expect(within(table).getByRole('columnheader', { name: 'du' })).toBeInTheDocument()
  expect(within(table).getByRole('columnheader', { name: 'die anderen' })).toBeInTheDocument()
  expect(within(table).getByRole('rowheader', { name: '1 Nordmann' })).toBeInTheDocument()
  expect(within(table).getByText('nur du')).toBeInTheDocument()
  expect(screen.getByText('Am umstrittensten')).toBeInTheDocument()
  expect(screen.getByText('Nordmann – Noten von 1,0 bis 5,0')).toBeInTheDocument()
  expect(screen.getByText('Am einigsten')).toBeInTheDocument()
  expect(screen.getByText('Nobilis – alle 4,0')).toBeInTheDocument()
})

it('words the favorite for rank 1 and for no rank', () => {
  const personal = (groupRank: number | null) => ({ ...full, personal: { ...full.personal!, favorite: { name: 'Nordmann', groupRank } } })
  const first = show(personal(1))
  expect(screen.getByText('Dein Favorit: Nordmann – wie bei allen Platz 1.')).toBeInTheDocument()
  first.unmount()
  show(personal(null))
  expect(screen.getByText('Dein Favorit: Nordmann.')).toBeInTheDocument()
})

it('words a consensus range', () => {
  show({ ...full, consensus: { position: 3, name: 'Nobilis', min: 3, max: 4 } })
  expect(screen.getByText('Nobilis – alle zwischen 3,0 und 4,0')).toBeInTheDocument()
})

it('uses the round scale', () => {
  show(full, 'five')
  expect(within(screen.getByRole('table')).getByText('5,0')).toBeInTheDocument()
  expect(screen.getByText('Dein Favorit: Nordmann – bei allen Platz 2.')).toBeInTheDocument()
})

it('group-only review is titled "Rückblick"', () => {
  show({ ...full, personal: null })
  expect(screen.getByText('Rückblick')).toBeInTheDocument()
  expect(screen.queryByText('Dein Rückblick')).not.toBeInTheDocument()
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
})

it('shows the own tree in its place and says the guest was at every tree', () => {
  show({ ...full, personal: { ...full.personal!, ownTree: { position: 3, name: 'Meiner', others: 4 }, visitedAll: 3 } })
  expect(screen.getByText('Du warst bei allen 3 Bäumen, einer davon ist dein eigener.')).toBeInTheDocument()
  const rows = within(screen.getByRole('table')).getAllByRole('row')
  expect(rows.at(-1)).toHaveTextContent('3 Meinerdein Baum4,0')
})

it('says nothing about visits while trees are missing', () => {
  show(full)
  expect(screen.queryByText(/Du warst bei allen/)).not.toBeInTheDocument()
})
