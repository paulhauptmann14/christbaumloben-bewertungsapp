// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const addWineAction = vi.fn()
vi.mock('@/app/tasting/[code]/admin/actions', () => ({
  addWineAction: { bind: () => (...args: unknown[]) => addWineAction(...args) },
  deleteWineAction: vi.fn(),
  moveWineAction: vi.fn(),
  updateWineAction: vi.fn(),
}))

import { WineManager } from './wine-manager'

const wines = [1, 2, 3].map((n) => ({ id: `id-${n}`, position: n, name: `Wein ${n}`, description: null }))

const setup = (locked: boolean) => render(<WineManager code="ABC123" wines={wines} locked={locked} />)

it('shows the lock hint with an info popover about wrongly poured wines while the tasting runs', async () => {
  setup(true)
  expect(screen.getByText(/Umsortieren geht weiter, Löschen nur in der Vorbereitung/)).toBeInTheDocument()
  expect(screen.queryByText(/Glas 2 war in Wahrheit Wein 3/)).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Umsortieren oder falsch eingeschenkt?' }))
  expect(screen.getByText(/Glas 2 war in Wahrheit Wein 3/)).toBeInTheDocument()
})

it('has no lock hint or info button in setup', () => {
  setup(false)
  expect(screen.queryByRole('button', { name: 'Umsortieren oder falsch eingeschenkt?' })).toBeNull()
})

it('marks only the name as required in the add form, with one legend', () => {
  render(<WineManager code="ABC123" wines={[]} locked={false} />)
  expect(screen.getAllByText('Pflichtfeld')).toHaveLength(1)
  const name = screen.getByRole('textbox', { name: 'Name' })
  expect(name).toBeRequired()
  expect(name).toHaveAttribute('aria-required', 'true')
  expect(screen.getByRole('textbox', { name: 'Beschreibung' })).not.toBeRequired()
  // The asterisk is decoration: the label's accessible name stays plain
  const stars = document.querySelectorAll('label [data-slot="required-mark"]')
  expect(stars).toHaveLength(1)
  expect(stars[0]).toHaveAttribute('aria-hidden', 'true')
  expect(stars[0].closest('label')).toHaveTextContent(/^Name$/)
})

it('has only the fields name and description', () => {
  render(<WineManager code="ABC123" wines={[]} locked={false} />)
  const form = screen.getByRole('button', { name: 'Wein hinzufügen' }).closest('form')!
  const names = [...form.querySelectorAll('[name]')].map((el) => el.getAttribute('name'))
  expect(names).toEqual(['name', 'description'])
})

it('offers an optional description with an example, shows it in the list and prefills it when editing', async () => {
  const wine = { id: 'id-1', position: 1, name: 'Nordmanntanne', description: 'Dicht & gerade' }
  render(<WineManager code="ABC123" wines={[wine]} locked={false} />)
  const add = screen.getByRole('button', { name: 'Wein hinzufügen' }).closest('form')!
  const field = within(add).getByRole('textbox', { name: 'Beschreibung' })
  expect(field).toHaveAttribute('maxLength', '200')
  expect(field).not.toBeRequired()
  expect(screen.getByText('Dicht & gerade')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Wein #1 bearbeiten' }))
  const form = screen.getByRole('button', { name: 'Speichern' }).closest('form')!
  expect(within(form).getByRole('textbox', { name: 'Beschreibung' })).toHaveValue('Dicht & gerade')
  expect(within(form).getByRole('textbox', { name: 'Name' })).toHaveValue('Nordmanntanne')
})

it('links each error text to its field', async () => {
  const fields = { name: 'Name', description: 'Beschreibung' }
  addWineAction.mockResolvedValueOnce({
    fieldErrors: Object.fromEntries(Object.keys(fields).map((key) => [key, [`Fehler bei ${key}`]])),
  })
  const user = userEvent.setup()
  render(<WineManager code="ABC123" wines={[]} locked={false} />)
  await user.click(screen.getByRole('button', { name: 'Wein hinzufügen' }))
  await screen.findByText('Fehler bei name')
  for (const [key, label] of Object.entries(fields)) {
    expect(screen.getByLabelText(label)).toHaveAccessibleDescription(`Fehler bei ${key}`)
  }
})
