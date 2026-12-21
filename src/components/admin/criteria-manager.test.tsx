// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { addCriterionAction, renameCriterionAction, setCriterionWeightAction } from '@/app/runde/[code]/admin/actions'
import { CriteriaManager } from './criteria-manager'

vi.mock('@/app/runde/[code]/admin/actions', () => ({
  addCriterionAction: vi.fn(),
  deleteCriterionAction: vi.fn(),
  moveCriterionAction: vi.fn(),
  renameCriterionAction: vi.fn(),
  setCriterionWeightAction: vi.fn(),
}))

const criteria = [
  { id: 'c1', name: 'Farbe', position: 1 },
  { id: 'c2', name: 'Geruch', position: 2 },
]
const withBonus = [...criteria, { id: 'c3', name: 'Krippe', position: 3, bonus: true }]
const setup = (locked = false) => render(<CriteriaManager code="8GXBW5" criteria={criteria} locked={locked} />)

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(addCriterionAction).mockResolvedValue({ ok: true })
  vi.mocked(renameCriterionAction).mockResolvedValue({ ok: true })
  vi.mocked(setCriterionWeightAction).mockResolvedValue({ ok: true })
})

it('focuses the name field when renaming opens', async () => {
  const user = userEvent.setup()
  setup()
  await user.click(screen.getByRole('button', { name: 'Farbe umbenennen' }))
  expect(screen.getByLabelText('Neuer Name')).toHaveFocus()
})

it('confirms an added criterion right at the add form', async () => {
  const user = userEvent.setup()
  setup()
  await user.type(screen.getByLabelText('Kriterium hinzufügen'), 'Preis-Leistung')
  await user.click(screen.getByRole('button', { name: 'Hinzufügen' }))
  expect(await screen.findByText('„Preis-Leistung“ hinzugefügt.')).toBeInTheDocument()
})

it('drops the confirmation once the host types the next name', async () => {
  const user = userEvent.setup()
  setup()
  await user.type(screen.getByLabelText('Kriterium hinzufügen'), 'Abgang')
  await user.click(screen.getByRole('button', { name: 'Hinzufügen' }))
  await screen.findByText('„Abgang“ hinzugefügt.')
  await user.type(screen.getByLabelText('Kriterium hinzufügen'), 'K')
  expect(screen.queryByText('„Abgang“ hinzugefügt.')).toBeNull()
})

it('shows no confirmation when adding fails', async () => {
  vi.mocked(addCriterionAction).mockResolvedValueOnce({ fieldErrors: { name: ['Bitte gib einen Namen ein.'] } })
  const user = userEvent.setup()
  setup()
  await user.click(screen.getByRole('button', { name: 'Hinzufügen' }))
  expect(await screen.findByText('Bitte gib einen Namen ein.')).toBeInTheDocument()
  expect(screen.queryByText(/hinzugefügt\./)).toBeNull()
})

it('links the error text to the name field', async () => {
  vi.mocked(addCriterionAction).mockResolvedValueOnce({ fieldErrors: { name: ['Bitte gib einen Namen ein.'] } })
  const user = userEvent.setup()
  setup()
  await user.click(screen.getByRole('button', { name: 'Hinzufügen' }))
  await screen.findByText('Bitte gib einen Namen ein.')
  expect(screen.getByLabelText('Kriterium hinzufügen')).toHaveAccessibleDescription('Bitte gib einen Namen ein.')
})

it('lists bonus criteria in their own "Zusatzpunkte" section', () => {
  render(<CriteriaManager code="8GXBW5" criteria={withBonus} locked={false} />)
  const section = screen.getByRole('region', { name: 'Zusatzpunkte' })
  expect(within(section).getByText('Krippe')).toBeInTheDocument()
  expect(within(section).queryByText('Farbe')).not.toBeInTheDocument()
  expect(screen.getByText('Farbe')).toBeInTheDocument()
})

it('has no "Zusatzpunkte" section without bonus criteria', () => {
  setup()
  expect(screen.queryByRole('region', { name: 'Zusatzpunkte' })).not.toBeInTheDocument()
})

it('sends the bonus checkbox with the new criterion', async () => {
  const user = userEvent.setup()
  setup()
  await user.type(screen.getByLabelText('Kriterium hinzufügen'), 'Easter Egg')
  await user.click(screen.getByLabelText('Als Zusatzpunkte (freiwillig, +0,1 je Stern)'))
  await user.click(screen.getByRole('button', { name: 'Hinzufügen' }))
  const fd = vi.mocked(addCriterionAction).mock.calls[0][2] as FormData
  expect(fd.get('name')).toBe('Easter Egg')
  expect(fd.get('bonus')).toBe('on')
})

it('offers a weight for each main criterion, 1× by default, none for bonus criteria', () => {
  render(<CriteriaManager code="8GXBW5" criteria={[...withBonus.slice(0, 1), { ...criteria[1], weight: 2 }, withBonus[2]]} locked />)
  expect(screen.getByRole('combobox', { name: 'Gewicht von Farbe' })).toHaveValue('1')
  expect(screen.getByRole('combobox', { name: 'Gewicht von Geruch' })).toHaveValue('2')
  expect(screen.queryByRole('combobox', { name: 'Gewicht von Krippe' })).not.toBeInTheDocument()
  // The structure lock (round running) doesn't lock the weights
  expect(screen.getByRole('combobox', { name: 'Gewicht von Farbe' })).toBeEnabled()
  expect(screen.getAllByRole('option').map((o) => o.textContent)).toContain('zählt 3×')
})

it('saves a new weight as soon as it is picked', async () => {
  const user = userEvent.setup()
  setup()
  await user.selectOptions(screen.getByRole('combobox', { name: 'Gewicht von Geruch' }), '3')
  expect(setCriterionWeightAction).toHaveBeenCalledTimes(1)
  const fd = vi.mocked(setCriterionWeightAction).mock.calls[0][3] as FormData
  expect(fd.get('weight')).toBe('3')
})

it('locks the weights once the round is finished', () => {
  render(<CriteriaManager code="8GXBW5" criteria={criteria} locked weightLocked />)
  expect(screen.getByRole('combobox', { name: 'Gewicht von Farbe' })).toBeDisabled()
})

it('keeps the "Zusatzpunkte" tick when adding fails – otherwise the next try adds a main criterion', async () => {
  vi.mocked(addCriterionAction).mockRejectedValueOnce(new TypeError('Failed to fetch'))
  setup()
  await userEvent.type(screen.getByLabelText('Kriterium hinzufügen'), 'Duft')
  await userEvent.click(screen.getByRole('checkbox', { name: /Als Zusatzpunkte/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Hinzufügen' }))
  expect(await screen.findByRole('alert')).toBeInTheDocument()
  expect(screen.getByLabelText('Kriterium hinzufügen')).toHaveValue('Duft')
  expect(screen.getByRole('checkbox', { name: /Als Zusatzpunkte/ })).toBeChecked()
})
