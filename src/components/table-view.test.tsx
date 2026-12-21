// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { TableView } from './table-view'

const show = (trees: { id: string; position: number; title: string; ratingCount: number; owners?: number }[], guests: number) =>
  render(
    <TableView name="Runde" description={null} code="8GXBW5" status="active" joinUrl="http://x" qrSvg="<svg/>" guests={guests} trees={trees} podium={null} scale="five" />,
  )

it('does not wait for ratings of the owner', () => {
  show(
    [
      { id: 'a', position: 1, title: 'Huber', ratingCount: 2, owners: 1 },
      { id: 'b', position: 2, title: 'Maier', ratingCount: 3 },
    ],
    3,
  )
  expect(screen.getByText('5 von 5 Bewertungen')).toBeInTheDocument()
  expect(screen.getByText('2 von 2')).toBeInTheDocument()
  expect(screen.getByText('3 von 3')).toBeInTheDocument()
})

it('expects every guest while nobody marked a tree', () => {
  show([{ id: 'a', position: 1, title: 'Huber', ratingCount: 1 }], 3)
  expect(screen.getByText('1 von 3 Bewertungen')).toBeInTheDocument()
})
