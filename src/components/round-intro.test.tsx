// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { RoundIntro } from './round-intro'

it('looks as before without a logo', () => {
  const { container } = render(<RoundIntro kicker="Du bist eingeladen zu" title="Hof Huber" />)
  expect(container.querySelector('img')).toBeNull()
  expect(screen.getByText('Du bist eingeladen zu')).toHaveClass('pt-28')
})

it('shows the logo above the kicker and the title', () => {
  const { container } = render(<RoundIntro kicker="Du bist eingeladen zu" title="Hof Huber" logoUrl="https://x/logo.png" />)
  const img = container.querySelector('img')!
  expect(img).toHaveAttribute('src', 'https://x/logo.png')
  // The name is visible right below – no double announcement
  expect(img).toHaveAttribute('alt', '')
  expect(img.compareDocumentPosition(screen.getByText('Du bist eingeladen zu')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
})
