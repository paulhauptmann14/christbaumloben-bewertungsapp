// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import { createRoundAction } from '@/app/new/actions'

vi.mock('@/app/new/actions', () => ({ createRoundAction: vi.fn() }))

import { CreateRoundForm } from './create-round-form'

// useRevealErrors scrolls to the first invalid field; jsdom has neither scrollIntoView nor matchMedia
Element.prototype.scrollIntoView = vi.fn()
window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as never

const PIN_ERROR = 'Bitte gib eine PIN mit 4–12 Ziffern ein.'

beforeEach(() => {
  vi.mocked(createRoundAction).mockReset()
  // Echoes the submitted values back with a PIN error, like the real action on a validation failure
  vi.mocked(createRoundAction).mockImplementation(async (_prev, fd: FormData) => ({
    ok: false,
    fieldErrors: { pin: [PIN_ERROR] },
    values: {
      name: String(fd.get('name') ?? ''),
      description: String(fd.get('description') ?? ''),
      preset: String(fd.get('preset') ?? ''),
    },
  }))
})

it('marks name and PIN as required, with one legend', () => {
  render(<CreateRoundForm />)
  expect(screen.getAllByText('Pflichtfeld')).toHaveLength(1)
  for (const name of ['Name der Runde', 'Deine Organisator-PIN']) {
    const field = screen.getByRole('textbox', { name })
    expect(field).toBeRequired()
    expect(field).toHaveAttribute('aria-required', 'true')
  }
  const stars = document.querySelectorAll('label [data-slot="required-mark"]')
  expect(stars).toHaveLength(2)
  for (const star of stars) expect(star).toHaveAttribute('aria-hidden', 'true')
})

it('links the error text to its field, next to the hint', async () => {
  const user = userEvent.setup()
  render(<CreateRoundForm />)
  const pin = screen.getByRole('textbox', { name: 'Deine Organisator-PIN' })
  expect(pin).not.toHaveAccessibleDescription(expect.stringContaining(PIN_ERROR))
  await user.click(screen.getByRole('button', { name: 'Lob-Runde erstellen' }))
  await screen.findByText(PIN_ERROR)
  expect(pin).toHaveAccessibleDescription(expect.stringContaining(PIN_ERROR))
  expect(pin).toHaveAccessibleDescription(expect.stringContaining('4–12 Ziffern'))
})
