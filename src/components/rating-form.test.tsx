// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ActionState } from '@/lib/action-state'
import { RatingForm } from './rating-form'
import { UnsavedGuardProvider, useUnsavedGuard } from './unsaved-guard'

beforeEach(() => {
  // jsdom has neither scrollIntoView nor matchMedia
  Element.prototype.scrollIntoView = vi.fn()
  window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as never
})

const criteria = [
  { id: 'a', name: 'Geruch', scaleMin: 1, scaleMax: 5 },
  { id: 'b', name: 'Geschmack', scaleMin: 1, scaleMax: 5 },
]

// The server answers like parseRatingForm: names the missing criteria
const failing = vi.fn(
  async (): Promise<ActionState> => ({
    fieldErrors: { c_a: ['Bitte vergib Sterne.'], c_b: ['Bitte vergib Sterne.'] },
    message: 'Bei Geruch und Geschmack fehlen noch Sterne.',
  }),
)

function renderForm(initialValues: Record<string, number> = {}) {
  render(<RatingForm action={failing} criteria={criteria} initialValues={initialValues} initialPraise="" isLast={false} />)
}

it('labels the praise as optional and says who sees them', () => {
  renderForm()
  expect(screen.getByLabelText('Dein Lob (freiwillig)')).toHaveAccessibleDescription(
    'Wird am Ende ohne deinen Namen allen gezeigt.',
  )
})

it('after a failed save: shows the message, marks "fehlt" and focuses the first row without stars', async () => {
  renderForm()
  await userEvent.click(screen.getByRole('button', { name: 'Speichern & weiter' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('Bei Geruch und Geschmack fehlen noch Sterne.')
  expect(screen.getAllByText('fehlt')).toHaveLength(2)
  const first = screen.getByRole('radiogroup', { name: 'Geruch' })
  expect(first.querySelector('[role="radio"]')).toHaveFocus()
})

it('skips rows that already have stars and drops "fehlt" as soon as one is set', async () => {
  failing.mockResolvedValueOnce({
    fieldErrors: { c_b: ['Bitte vergib Sterne.'] },
    message: 'Bei Geschmack fehlen noch Sterne.',
  })
  renderForm({ a: 4 })
  await userEvent.click(screen.getByRole('button', { name: 'Speichern & weiter' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('Bei Geschmack fehlen noch Sterne.')
  expect(screen.getAllByText('fehlt')).toHaveLength(1)
  expect(screen.getByRole('radiogroup', { name: 'Geschmack' }).querySelector('[role="radio"]')).toHaveFocus()

  await userEvent.click(within(screen.getByRole('radiogroup', { name: 'Geschmack' })).getByRole('radio', { name: '2 von 5 Sternen' }))
  expect(screen.queryByText('fehlt')).not.toBeInTheDocument()
})

const hbCriteria = [
  { id: 'a', name: 'Geruch', scaleMin: 1, scaleMax: 5 },
  { id: 'x', name: 'Zusätzliche Elemente', scaleMin: 1, scaleMax: 5, bonus: true },
]

const fields = (form: HTMLFormElement) => Object.fromEntries(new FormData(form).entries())

function renderHb(props: { initialValues?: Record<string, number>; initialBeer?: number | null; initialSchnaps?: number | null } = {}) {
  const action = vi.fn(async (): Promise<ActionState> => ({ ok: true }))
  const { container } = render(
    <RatingForm action={action} criteria={hbCriteria} initialValues={props.initialValues ?? {}} initialPraise="" isLast={false} initialBeer={props.initialBeer ?? null} initialSchnaps={props.initialSchnaps ?? null} />,
  )
  return container.querySelector('form')!
}

it('shows bonus criteria in their own optional section, empty and never marked missing', async () => {
  renderHb({ initialValues: { a: 4 } })
  expect(screen.getByRole('heading', { name: 'Zusatzpunkte' })).toBeVisible()
  expect(screen.getByText('Freiwillig – jeder Stern bringt +0,1.')).toBeVisible()
  const bonus = screen.getByRole('radiogroup', { name: 'Zusätzliche Elemente' })
  expect(bonus).toHaveAccessibleDescription('keine')
  await userEvent.click(within(bonus).getByRole('radio', { name: '2 von 5 Sternen' }))
  await userEvent.click(within(bonus).getByRole('radio', { name: '2 von 5 Sternen' }))
  expect(screen.getByRole('radiogroup', { name: 'Zusätzliche Elemente' })).toHaveAccessibleDescription('keine')
})

it('submits an empty bonus field and the main stars', () => {
  const form = renderHb({ initialValues: { a: 4 } })
  expect(fields(form)).toMatchObject({ c_a: '4', c_x: '' })
})

it('has no bonus section without bonus criteria', () => {
  renderForm()
  expect(screen.queryByRole('heading', { name: 'Zusatzpunkte' })).not.toBeInTheDocument()
})

it('shows the drink counters in every round, prefilled and submitted as hidden fields', async () => {
  const form = renderHb({ initialBeer: 2, initialSchnaps: null })
  expect(screen.getByRole('heading', { name: 'Getränke bisher' })).toBeVisible()
  expect(screen.getByText('Zur Beurteilung der Zurechnungsfähigkeit: Wie viel hast du bis jetzt getrunken?')).toBeVisible()
  expect(fields(form)).toMatchObject({ beer: '2', schnaps: '' })
  await userEvent.click(screen.getByRole('button', { name: 'Ein Bier mehr' }))
  await userEvent.click(screen.getByRole('button', { name: 'Ein Schnaps mehr' }))
  expect(fields(form)).toMatchObject({ beer: '3', schnaps: '1' })
})

it('shows the drink counters without bonus criteria too', () => {
  renderForm()
  expect(screen.getByRole('group', { name: 'Bier' })).toBeVisible()
  expect(screen.getByRole('group', { name: 'Schnaps' })).toBeVisible()
})

it('marks the page as unsaved when a drink count changes, but not on mount', async () => {
  let dirty: () => boolean = () => false
  function Probe() {
    dirty = useUnsavedGuard().isDirty
    return null
  }
  render(
    <UnsavedGuardProvider>
      <Probe />
      <RatingForm action={failing} criteria={criteria} initialValues={{}} initialPraise="" isLast={false} initialBeer={1} initialSchnaps={null} />
    </UnsavedGuardProvider>,
  )
  expect(dirty()).toBe(false)
  await userEvent.click(screen.getByRole('button', { name: 'Ein Bier mehr' }))
  expect(dirty()).toBe(true)
})
