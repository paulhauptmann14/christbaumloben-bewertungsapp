// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { PhotoZipButton } from './photo-zip-button'

it('says so instead of leaving photos out when some could not be loaded with the page', async () => {
  const fetcher = vi.spyOn(globalThis, 'fetch')
  render(<PhotoZipButton photos={[{ name: 'a.jpg', url: 'a' }]} total={2} filename="fotos.zip" />)
  await userEvent.click(screen.getByRole('button', { name: 'Alle Fotos' }))
  expect(await screen.findByText(/Die Fotos ließen sich nicht laden/)).toBeInTheDocument()
  expect(fetcher).not.toHaveBeenCalled()
})
