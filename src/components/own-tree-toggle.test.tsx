// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { expect, it, vi } from 'vitest'
import { OwnTreeToggle } from './own-tree-toggle'
import { UnsavedGuardProvider, useUnsavedGuard } from './unsaved-guard'

const Dirty = () => {
  const guard = useUnsavedGuard()
  return <button onClick={guard.markDirty}>Stern</button>
}

it('marks the tree as own', async () => {
  const action = vi.fn().mockResolvedValue(undefined)
  render(<OwnTreeToggle action={action} own={false} />)
  await userEvent.click(screen.getByRole('button', { name: 'Das ist mein Baum' }))
  expect(action).toHaveBeenCalledWith(true)
})

it('takes the mark back', async () => {
  const action = vi.fn().mockResolvedValue(undefined)
  render(<OwnTreeToggle action={action} own />)
  await userEvent.click(screen.getByRole('button', { name: 'Doch nicht mein Baum' }))
  expect(action).toHaveBeenCalledWith(false)
})

it('shows why it did not work, also without network', async () => {
  const action = vi.fn().mockResolvedValueOnce({ message: 'Die Runde ist schon beendet.' }).mockRejectedValueOnce(new TypeError('Failed to fetch'))
  render(<OwnTreeToggle action={action} own={false} />)
  const button = screen.getByRole('button')
  await userEvent.click(button)
  expect(await screen.findByText('Die Runde ist schon beendet.')).toBeInTheDocument()
  await userEvent.click(button)
  expect(await screen.findByText('Das hat nicht geklappt. Versuch es gleich nochmal.')).toBeInTheDocument()
})

it('warns once before unsaved stars would be lost', async () => {
  const action = vi.fn().mockResolvedValue(undefined)
  render(
    <UnsavedGuardProvider>
      <Dirty />
      <OwnTreeToggle action={action} own={false} />
    </UnsavedGuardProvider>,
  )
  await userEvent.click(screen.getByRole('button', { name: 'Stern' }))
  await userEvent.click(screen.getByRole('button', { name: 'Das ist mein Baum' }))
  expect(action).not.toHaveBeenCalled()
  await userEvent.click(screen.getByRole('button', { name: 'Das ist mein Baum' }))
  expect(action).toHaveBeenCalledWith(true)
})

it('hands the keyboard focus to its counterpart, which stands in another place of the page', async () => {
  const Page = () => {
    const [own, setOwn] = useState(false)
    const action = async (next: boolean) => {
      setOwn(next)
      return undefined
    }
    return own ? <section><OwnTreeToggle action={action} own /></section> : <OwnTreeToggle action={action} own={false} />
  }
  render(<Page />)
  await userEvent.click(screen.getByRole('button', { name: 'Das ist mein Baum' }))
  expect(await screen.findByRole('button', { name: 'Doch nicht mein Baum' })).toHaveFocus()
  await userEvent.click(screen.getByRole('button', { name: 'Doch nicht mein Baum' }))
  expect(await screen.findByRole('button', { name: 'Das ist mein Baum' })).toHaveFocus()
})
