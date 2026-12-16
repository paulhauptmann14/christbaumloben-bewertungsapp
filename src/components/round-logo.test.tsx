// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { RoundLogo } from './round-logo'

it('renders nothing without a logo', () => {
  const { container } = render(<RoundLogo url={null} alt="Logo von Hof" size="sm" />)
  expect(container).toBeEmptyDOMElement()
  const again = render(<RoundLogo url={undefined} alt="" size="lg" />)
  expect(again.container).toBeEmptyDOMElement()
})

it('shows the logo with its alt text', () => {
  render(<RoundLogo url="https://x/logo.png" alt="Logo von Hof" size="sm" />)
  const img = screen.getByRole('img', { name: 'Logo von Hof' })
  expect(img).toHaveAttribute('src', 'https://x/logo.png')
})

it('is decorative (empty alt) when the round name is visible next to it', () => {
  const { container } = render(<RoundLogo url="https://x/logo.png" alt="" size="lg" />)
  expect(container.querySelector('img')).toHaveAttribute('alt', '')
})
