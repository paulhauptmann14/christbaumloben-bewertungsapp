// @vitest-environment jsdom
/* eslint-disable @next/next/no-img-element -- plain images to wait for */
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { PrintButton } from './print-button'

const print = vi.fn()
beforeEach(() => {
  print.mockClear()
  vi.stubGlobal('print', print)
})

it('prints at once when every image is there', () => {
  render(<PrintButton />)
  fireEvent.click(screen.getByRole('button', { name: 'Drucken / Als PDF sichern' }))
  expect(print).toHaveBeenCalledTimes(1)
})

it('waits for images still loading, a broken one included', async () => {
  render(
    <>
      <PrintButton />
      <img alt="eins" src="https://x.supabase.co/sign/1.jpg" />
      <img alt="zwei" src="https://x.supabase.co/sign/2.jpg" />
    </>,
  )
  for (const img of screen.getAllByRole('img')) Object.defineProperty(img, 'complete', { value: false })
  fireEvent.click(screen.getByRole('button'))
  expect(print).not.toHaveBeenCalled()
  expect(screen.getByRole('button', { name: 'Fotos werden geladen …' })).toBeDisabled()
  fireEvent.load(screen.getByAltText('eins'))
  expect(print).not.toHaveBeenCalled()
  fireEvent.error(screen.getByAltText('zwei'))
  await waitFor(() => expect(print).toHaveBeenCalledTimes(1))
  expect(screen.getByRole('button', { name: 'Drucken / Als PDF sichern' })).toBeEnabled()
})
