// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PhotoStrip } from './photo-strip'

const photos = [1, 2, 3].map((n) => ({ id: `p${n}`, url: `https://x.supabase.co/sign/${n}.jpg` }))
const scrollTo = vi.fn()

beforeEach(() => {
  scrollTo.mockClear()
  // jsdom has neither modal dialogs nor layout
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open')
    this.dispatchEvent(new Event('close'))
  }
  Element.prototype.scrollTo = scrollTo as unknown as typeof Element.prototype.scrollTo
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(400)
})

it('opens the tapped photo large and closes it again', async () => {
  const user = userEvent.setup()
  render(<PhotoStrip photos={photos} treeName="Nordmann" />)
  expect(screen.queryByRole('dialog')).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Nordmann, Foto 2 vergrößern' }))
  const dialog = screen.getByRole('dialog', { name: 'Fotos von Nordmann' })
  expect(within(dialog).getAllByRole('img').map((img) => img.getAttribute('src'))).toEqual(photos.map((p) => p.url))
  expect(dialog).toHaveFocus()
  // Starts at the tapped photo, without travelling there
  expect(scrollTo).toHaveBeenCalledWith({ left: 400, behavior: 'instant' })
  expect(within(dialog).getByText('2 von 3')).toBeInTheDocument()

  await user.click(within(dialog).getByRole('button', { name: 'Schließen' }))
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('moves between the photos with the buttons and arrow keys and stops at the ends', async () => {
  const user = userEvent.setup()
  render(<PhotoStrip photos={photos} treeName="Nordmann" />)
  await user.click(screen.getByRole('button', { name: 'Nordmann vergrößern' }))
  const dialog = screen.getByRole('dialog')
  expect(within(dialog).getByRole('button', { name: 'Vorheriges Foto' })).toBeDisabled()

  scrollTo.mockClear()
  await user.click(within(dialog).getByRole('button', { name: 'Nächstes Foto' }))
  expect(scrollTo).toHaveBeenLastCalledWith({ left: 400 })

  // The counter follows the scroll position, so swiping updates it too
  const scroller = within(dialog).getByRole('list')
  scroller.scrollLeft = 800
  fireEvent.scroll(scroller)
  expect(within(dialog).getByText('3 von 3')).toBeInTheDocument()
  expect(within(dialog).getByRole('button', { name: 'Nächstes Foto' })).toBeDisabled()

  scrollTo.mockClear()
  fireEvent.keyDown(dialog, { key: 'ArrowRight' })
  expect(scrollTo).not.toHaveBeenCalled()
  fireEvent.keyDown(dialog, { key: 'ArrowLeft' })
  expect(scrollTo).toHaveBeenLastCalledWith({ left: 400 })
})

it('closes on a tap beside the photo, not on the photo itself', async () => {
  const user = userEvent.setup()
  render(<PhotoStrip photos={photos.slice(0, 1)} treeName="Nordmann" />)
  await user.click(screen.getByRole('button', { name: 'Nordmann vergrößern' }))
  const dialog = screen.getByRole('dialog', { name: 'Foto von Nordmann' })
  // A single photo needs neither counter nor arrows
  expect(within(dialog).queryByText('1 von 1')).toBeNull()
  expect(within(dialog).queryByRole('button', { name: 'Nächstes Foto' })).toBeNull()

  await user.click(within(dialog).getByRole('img'))
  expect(screen.getByRole('dialog')).toBeInTheDocument()
  await user.click(within(dialog).getByRole('listitem'))
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('neither submits the rating form around it nor starts a tree swipe', async () => {
  const submit = vi.fn((e: React.FormEvent) => e.preventDefault())
  const user = userEvent.setup()
  render(
    <form onSubmit={submit}>
      <PhotoStrip photos={photos} treeName="Nordmann" />
    </form>,
  )
  await user.click(screen.getByRole('button', { name: 'Nordmann vergrößern' }))
  const dialog = screen.getByRole('dialog')
  expect(dialog).toHaveAttribute('data-swipe-ignore')
  await user.click(within(dialog).getByRole('button', { name: 'Nächstes Foto' }))
  await user.click(within(dialog).getByRole('button', { name: 'Schließen' }))
  expect(submit).not.toHaveBeenCalled()
})
