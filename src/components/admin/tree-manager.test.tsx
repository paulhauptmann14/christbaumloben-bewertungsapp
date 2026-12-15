// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const addTreeAction = vi.fn()
vi.mock('@/app/runde/[code]/admin/actions', () => ({
  addTreeAction: { bind: () => (...args: unknown[]) => addTreeAction(...args) },
  deleteTreeAction: vi.fn(),
  moveTreeAction: vi.fn(),
  updateTreeAction: vi.fn(),
}))

import { TreeManager } from './tree-manager'

const trees = [1, 2, 3].map((n) => ({ id: `id-${n}`, position: n, name: `Baum ${n}`, description: null, species: null, heightCm: null }))

const setup = (locked: boolean) => render(<TreeManager code="ABC123" trees={trees} locked={locked} />)

it('shows the lock hint with an info popover about wrongly rated trees while the round runs', async () => {
  setup(true)
  expect(screen.getByText(/Umsortieren geht weiter, Löschen nur in der Vorbereitung/)).toBeInTheDocument()
  expect(screen.queryByText(/Baum 2 war in Wahrheit Baum 3/)).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Umsortieren oder falschen Baum bewertet?' }))
  expect(screen.getByText(/Baum 2 war in Wahrheit Baum 3/)).toBeInTheDocument()
})

it('has no lock hint or info button in setup', () => {
  setup(false)
  expect(screen.queryByRole('button', { name: 'Umsortieren oder falschen Baum bewertet?' })).toBeNull()
})

it('marks only the name as required in the add form, with one legend', () => {
  render(<TreeManager code="ABC123" trees={[]} locked={false} />)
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

it('has the fields name, species, height and description', () => {
  render(<TreeManager code="ABC123" trees={[]} locked={false} />)
  const form = screen.getByRole('button', { name: 'Baum hinzufügen' }).closest('form')!
  const names = [...form.querySelectorAll('[name]')].map((el) => el.getAttribute('name'))
  expect(names).toEqual(['name', 'species', 'heightCm', 'description'])
})

it('offers an optional description with an example, shows it in the list and prefills it when editing', async () => {
  const tree = { id: 'id-1', position: 1, name: 'Nordmanntanne', description: 'Dicht & gerade', species: null, heightCm: null }
  render(<TreeManager code="ABC123" trees={[tree]} locked={false} />)
  const add = screen.getByRole('button', { name: 'Baum hinzufügen' }).closest('form')!
  const field = within(add).getByRole('textbox', { name: 'Beschreibung' })
  expect(field).toHaveAttribute('maxLength', '200')
  expect(field).not.toBeRequired()
  expect(screen.getByText('Dicht & gerade')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Baum #1 bearbeiten' }))
  const form = screen.getByRole('button', { name: 'Speichern' }).closest('form')!
  expect(within(form).getByRole('textbox', { name: 'Beschreibung' })).toHaveValue('Dicht & gerade')
  expect(within(form).getByRole('textbox', { name: 'Name' })).toHaveValue('Nordmanntanne')
})

it('links each error text to its field', async () => {
  const fields = { name: 'Name', species: 'Baumart', heightCm: 'Höhe in cm', description: 'Beschreibung' }
  addTreeAction.mockResolvedValueOnce({
    fieldErrors: Object.fromEntries(Object.keys(fields).map((key) => [key, [`Fehler bei ${key}`]])),
  })
  const user = userEvent.setup()
  render(<TreeManager code="ABC123" trees={[]} locked={false} />)
  await user.click(screen.getByRole('button', { name: 'Baum hinzufügen' }))
  await screen.findByText('Fehler bei name')
  for (const [key, label] of Object.entries(fields)) {
    expect(screen.getByLabelText(label)).toHaveAccessibleDescription(`Fehler bei ${key}`)
  }
})

it('offers all species in a select and a numeric height, prefilled when editing', async () => {
  const tree = { id: 'id-1', position: 1, name: 'Familie Huber', description: null, species: 'fichte' as const, heightCm: 220 }
  render(<TreeManager code="ABC123" trees={[tree]} locked={false} />)
  const add = screen.getByRole('button', { name: 'Baum hinzufügen' }).closest('form')!
  const select = within(add).getByLabelText('Baumart') as HTMLSelectElement
  expect([...select.options].map((o) => o.textContent)).toEqual([
    'Keine Angabe', 'Nordmanntanne', 'Fichte', 'Blaufichte', 'Nobilistanne', 'Kiefer', 'Douglasie', 'Künstlich', 'Andere',
  ])
  expect(select).not.toBeRequired()
  expect(within(add).getByLabelText('Höhe in cm')).not.toBeRequired()
  expect(screen.getByText('Fichte · 2,20 m')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Baum #1 bearbeiten' }))
  const form = screen.getByRole('button', { name: 'Speichern' }).closest('form')!
  expect(within(form).getByLabelText('Baumart')).toHaveValue('fichte')
  expect(within(form).getByLabelText('Höhe in cm')).toHaveValue('220')
})
