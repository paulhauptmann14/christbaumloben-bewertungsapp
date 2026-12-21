// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { NOT_SENT } from '@/components/keep-input'
import { TreeForm } from './tree-form'

vi.mock('@/app/runde/[code]/admin/actions', () => ({ createPhotoUploadAction: vi.fn(), confirmPhotoAction: vi.fn() }))
afterEach(cleanup)

it('keeps the typed tree when there is no network', async () => {
  render(<TreeForm code="8GXBW5" action={vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))} submitLabel="Baum hinzufügen" />)
  fireEvent.change(screen.getByLabelText(/Baumbesitzer/), { target: { value: 'Familie Huber' } })
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Baum hinzufügen' })))
  expect(await screen.findByRole('alert')).toHaveTextContent(NOT_SENT)
  expect(screen.getByLabelText(/Baumbesitzer/)).toHaveValue('Familie Huber')
})
