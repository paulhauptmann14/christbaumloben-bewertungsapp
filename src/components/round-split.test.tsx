// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { RoundSplit } from './round-split'

it('renders the aside once, between top and content, when there is a top', () => {
  const { container } = render(
    <RoundSplit aside={<p>Liste</p>} top={<p>Kopf</p>}>
      <p>Knöpfe</p>
    </RoundSplit>,
  )
  expect(screen.getAllByText('Liste')).toHaveLength(1)
  expect(screen.getByRole('complementary', { name: 'Bäume' })).toBeTruthy()
  expect(container.textContent).toBe('KopfListeKnöpfe')
})

it('keeps the aside for large screens only without a top', () => {
  render(
    <RoundSplit aside={<p>Liste</p>}>
      <p>Inhalt</p>
    </RoundSplit>,
  )
  expect(screen.getByRole('complementary', { name: 'Bäume' }).className).toContain('hidden lg:block')
})
