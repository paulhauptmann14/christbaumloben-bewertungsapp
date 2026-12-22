// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { signOutAction } from '@/app/runde/[code]/admin/actions'
import { NOT_SENT } from '@/components/keep-input'
import { SignOut } from './sign-out'

vi.mock('@/app/runde/[code]/admin/actions', () => ({ signOutAction: vi.fn() }))

beforeEach(() => vi.clearAllMocks())

const openDialog = async () => {
  render(<SignOut code="8GXBW5" />)
  await userEvent.click(await screen.findByRole('button', { name: 'Von diesem Gerät abmelden' }))
  return screen.getByRole('alertdialog')
}

it('asks first and warns that the PIN is needed to come back', async () => {
  const dialog = await openDialog()
  expect(within(dialog).getByText(/nur mit dem Code 8GXBW5 und deiner PIN/)).toBeInTheDocument()
  expect(within(dialog).getByText(/lässt sich nicht zurücksetzen/)).toBeInTheDocument()
  expect(signOutAction).not.toHaveBeenCalled()

  await userEvent.click(within(dialog).getByRole('button', { name: 'Abmelden' }))
  expect(signOutAction).toHaveBeenCalledOnce()
  expect(vi.mocked(signOutAction).mock.calls[0][0]).toBe('8GXBW5')
})

it('says so when the request does not get through', async () => {
  vi.mocked(signOutAction).mockRejectedValue(new TypeError('Failed to fetch'))
  const dialog = await openDialog()
  await userEvent.click(within(dialog).getByRole('button', { name: 'Abmelden' }))
  expect(await screen.findByText(NOT_SENT)).toBeInTheDocument()
})
