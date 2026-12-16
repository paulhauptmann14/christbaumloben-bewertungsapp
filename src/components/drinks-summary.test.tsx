// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { DrinksSummary } from './drinks-summary'

const base = { total: null, mine: null }

it('shows the distinct names below the averages', () => {
  render(
    <DrinksSummary
      summary={{
        ...base,
        trees: [{ position: 2, name: 'Familie Huber', beer: 3, schnaps: 1, beerNames: ['Augustiner Helles'], schnapsNames: ['Williams'] }],
      }}
    />,
  )
  const region = screen.getByRole('region', { name: 'Zurechnungsfähigkeit' })
  expect(region).toHaveTextContent('Baum #2 · Familie Huber – im Schnitt 3,0 Bier · 1,0 Schnaps')
  expect(region).toHaveTextContent('Bier: Augustiner Helles · Schnaps: Williams')
})

it('leaves out a kind without names and shows a tree that has names only', () => {
  render(
    <DrinksSummary
      summary={{
        ...base,
        trees: [{ position: 1, name: 'Omas Baum', beer: null, schnaps: null, beerNames: ['Helles', 'Pils'], schnapsNames: [] }],
      }}
    />,
  )
  const region = screen.getByRole('region', { name: 'Zurechnungsfähigkeit' })
  expect(region).toHaveTextContent('Baum #1 · Omas Baum')
  expect(region).not.toHaveTextContent('im Schnitt')
  expect(region).toHaveTextContent('Bier: Helles, Pils')
  expect(region).not.toHaveTextContent('Schnaps:')
})

it('has no names line without names', () => {
  render(<DrinksSummary summary={{ ...base, trees: [{ position: 1, name: 'A', beer: 1, schnaps: null, beerNames: [], schnapsNames: [] }] }} />)
  expect(screen.getByRole('region')).not.toHaveTextContent('Bier:')
})

it('leaves out the total line when nobody counted drinks', () => {
  render(
    <DrinksSummary
      summary={{ ...base, trees: [{ position: 1, name: 'Omas Baum', beer: null, schnaps: null, beerNames: ['Helles'], schnapsNames: [] }] }}
    />,
  )
  expect(screen.queryByText(/Zusammen/)).not.toBeInTheDocument()
})
