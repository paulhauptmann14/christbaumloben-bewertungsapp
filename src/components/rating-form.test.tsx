// @vitest-environment jsdom
import { Component, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ActionState } from '@/lib/action-state'
import { keepPending } from './pending-ratings'
import { rejectPending } from './rating-drafts'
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

it('has two optional name fields at the very bottom, prefilled and limited to 60 characters', async () => {
  const action = vi.fn(async (): Promise<ActionState> => ({ ok: true }))
  const { container } = render(
    <RatingForm action={action} criteria={criteria} initialValues={{}} initialPraise="" isLast={false} initialBeerName="Augustiner Helles" initialSchnapsName={null} />,
  )
  const beerName = screen.getByLabelText('Welches Bier?')
  const schnapsName = screen.getByLabelText('Welcher Schnaps?')
  expect(beerName).toHaveValue('Augustiner Helles')
  expect(schnapsName).toHaveValue('')
  expect(beerName).toHaveAttribute('maxlength', '60')
  expect(beerName).toHaveAttribute('placeholder', 'z. B. Augustiner Helles')
  expect(schnapsName).toHaveAttribute('placeholder', 'z. B. Williams')
  // After the praise field
  const order = [...container.querySelectorAll('textarea, input[type="text"]')].map((el) => el.getAttribute('name'))
  expect(order).toEqual(['praise', 'beerName', 'schnapsName'])
  await userEvent.type(schnapsName, 'Williams')
  expect(fields(container.querySelector('form')!)).toMatchObject({ beerName: 'Augustiner Helles', schnapsName: 'Williams' })
})

it('marks the page as unsaved when a drink name changes, but not on mount', async () => {
  let dirty: () => boolean = () => false
  function Probe() {
    dirty = useUnsavedGuard().isDirty
    return null
  }
  render(
    <UnsavedGuardProvider>
      <Probe />
      <RatingForm action={failing} criteria={criteria} initialValues={{}} initialPraise="" isLast={false} />
    </UnsavedGuardProvider>,
  )
  expect(dirty()).toBe(false)
  await userEvent.type(screen.getByLabelText('Welches Bier?'), 'x')
  expect(dirty()).toBe(true)
})

it('shows the error of a name field', async () => {
  const tooLong = vi.fn(async (): Promise<ActionState> => ({ fieldErrors: { beerName: ['Maximal 60 Zeichen.'] }, message: 'Bitte prüf deine Eingaben.' }))
  render(<RatingForm action={tooLong} criteria={criteria} initialValues={{ a: 3, b: 3 }} initialPraise="" isLast={false} />)
  await userEvent.click(screen.getByRole('button', { name: 'Speichern & weiter' }))
  const field = await screen.findByLabelText('Welches Bier?')
  await screen.findByText('Maximal 60 Zeichen.')
  expect(field).toHaveAccessibleDescription('Maximal 60 Zeichen.')
  expect(field).toHaveAttribute('aria-invalid', 'true')
})

describe('without network', () => {
  const TREE = '11111111-1111-4111-8111-111111111111'
  const offline = { code: '8GXBW5', treeId: TREE, position: 3 }
  let online = true

  beforeEach(() => {
    localStorage.clear()
    online = true
    vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online)
  })
  afterEach(() => vi.restoreAllMocks())

  it('keeps the rating on the phone and says it is not sent yet', async () => {
    const action = vi.fn(async (): Promise<ActionState> => undefined)
    render(<RatingForm action={action} criteria={criteria} initialValues={{ a: 4, b: 2 }} initialPraise="" isLast={false} offline={offline} />)
    const status = screen.getByRole('status')
    expect(status).toBeEmptyDOMElement()

    online = false
    await userEvent.click(screen.getByRole('button', { name: 'Speichern & weiter' }))
    await waitFor(() =>
      expect(status).toHaveTextContent('Wartet auf Netz. Gespeichert auf deinem Handy – wird gesendet, sobald du wieder Netz hast.'),
    )
    expect(action).not.toHaveBeenCalled()
    expect(JSON.parse(localStorage.getItem('cb_pending_ratings:8GXBW5')!)[0]).toMatchObject({ treeId: TREE, position: 3 })
    // Not counted as rated: no "gespeichert" anywhere
    expect(screen.queryByText(/Baum #3 gespeichert/)).not.toBeInTheDocument()

    // Sent later (the queue empties): the note goes away
    act(() => {
      localStorage.removeItem('cb_pending_ratings:8GXBW5')
      window.dispatchEvent(new StorageEvent('storage'))
    })
    expect(status).toBeEmptyDOMElement()
  })

  it('shows what is waiting from an earlier visit', () => {
    localStorage.setItem(
      'cb_pending_ratings:8GXBW5',
      JSON.stringify([{ treeId: TREE, position: 3, fields: [['c_a', '4']], savedAt: Date.now() }]),
    )
    render(<RatingForm action={failing} criteria={criteria} initialValues={{}} initialPraise="" isLast={false} offline={offline} />)
    expect(screen.getByRole('status')).toHaveTextContent('Wartet auf Netz.')
  })

  it('asks for missing stars instead of keeping an incomplete rating', async () => {
    online = false
    const action = vi.fn(async (): Promise<ActionState> => undefined)
    render(<RatingForm action={action} criteria={criteria} initialValues={{ a: 4 }} initialPraise="" isLast={false} offline={offline} />)
    await userEvent.click(screen.getByRole('button', { name: 'Speichern & weiter' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Bei Geschmack fehlen noch Sterne.')
    expect(action).not.toHaveBeenCalled()
    expect(localStorage.getItem('cb_pending_ratings:8GXBW5')).toBeNull()
  })
})

it('counts stars set with the arrow keys as unsaved', async () => {
  let dirty: () => boolean = () => false
  function Probe() {
    dirty = useUnsavedGuard().isDirty
    return null
  }
  render(
    <UnsavedGuardProvider>
      <Probe />
      <RatingForm action={failing} criteria={criteria} initialValues={{}} initialPraise="" isLast={false} />
    </UnsavedGuardProvider>,
  )
  screen.getAllByRole('radio')[0].focus()
  await userEvent.keyboard('{ArrowRight}')
  expect(dirty()).toBe(true)
})

it('shows a rating that still waits on the phone when the tree is opened again', () => {
  const offline = { code: '8GXBW5', treeId: '11111111-1111-4111-8111-111111111111', position: 1 }
  keepPending(offline.code, {
    treeId: offline.treeId,
    position: 1,
    fields: [['c_a', '4'], ['c_b', '5'], ['praise', 'Schön'], ['beer', '2'], ['schnaps', ''], ['beerName', 'Helles']],
    savedAt: Date.now(),
  })
  render(<RatingForm action={failing} criteria={criteria} initialValues={{ a: 1 }} initialPraise="" isLast={false} initialSchnaps={3} offline={offline} />)
  const stars = (name: string) => within(screen.getByRole('radiogroup', { name })).getByRole('radio', { checked: true })
  expect(stars('Geruch')).toHaveAccessibleName(/^4/)
  expect(stars('Geschmack')).toHaveAccessibleName(/^5/)
  expect(screen.getByLabelText(/Dein Lob/)).toHaveValue('Schön')
  expect(screen.getByLabelText('Welches Bier?')).toHaveValue('Helles')
  expect(document.querySelector('input[name=beer]')).toHaveValue('2')
  expect(document.querySelector('input[name=schnaps]')).toHaveValue('')
  localStorage.clear()
})

it('leaves alone what the guest types while a save is stuck, and still counts it as unsaved', async () => {
  localStorage.clear()
  let dirty: () => boolean = () => false
  function Probe() {
    const guard = useUnsavedGuard()
    dirty = guard.isDirty
    return <button onClick={guard.markDirty}>edit</button>
  }
  let fail!: (error: Error) => void
  const action = () => new Promise<ActionState>((_, reject) => (fail = reject))
  render(
    <UnsavedGuardProvider>
      <Probe />
      <RatingForm
        action={action}
        criteria={criteria}
        initialValues={{ a: 2, b: 2 }}
        initialPraise=""
        isLast={false}
        offline={{ code: '8GXBW5', treeId: '11111111-1111-4111-8111-111111111111', position: 1 }}
      />
    </UnsavedGuardProvider>,
  )
  await userEvent.click(screen.getByRole('button', { name: 'Speichern & weiter' }))
  await userEvent.type(screen.getByLabelText(/Dein Lob/), 'Toller Baum')
  await userEvent.click(screen.getByText('edit'))
  await act(async () => fail(new TypeError('Failed to fetch')))
  expect(await screen.findByText(/Wartet auf Netz/)).toBeInTheDocument()
  expect(screen.getByLabelText(/Dein Lob/)).toHaveValue('Toller Baum')
  expect(dirty()).toBe(true)
  localStorage.clear()
})

describe('draft of an unsaved rating', () => {
  const offline = { code: '8GXBW5', treeId: '11111111-1111-4111-8111-111111111111', position: 1 }
  const DRAFTS = 'cb_rating_drafts'
  const RESTORED = /Angefangene Bewertung wiederhergestellt/
  let dirty: () => boolean = () => false

  function Probe() {
    dirty = useUnsavedGuard().isDirty
    return null
  }
  const open = (props: Partial<Parameters<typeof RatingForm>[0]> = {}) =>
    render(
      <UnsavedGuardProvider>
        <Probe />
        <RatingForm action={failing} criteria={criteria} initialValues={{}} initialPraise="" isLast={false} offline={offline} {...props} />
      </UnsavedGuardProvider>,
    )
  const star = (name: string, n: number) => within(screen.getByRole('radiogroup', { name })).getByRole('radio', { name: new RegExp(`^${n}`) })

  beforeEach(() => localStorage.clear())
  afterEach(() => localStorage.clear())

  it('is there again after a reload, marked as not saved yet', async () => {
    const first = open()
    await userEvent.click(star('Geruch', 4))
    await userEvent.type(screen.getByLabelText(/Dein Lob/), 'Toll')
    first.unmount()

    open()
    expect(star('Geruch', 4)).toBeChecked()
    expect(screen.getByLabelText(/Dein Lob/)).toHaveValue('Toll')
    expect(screen.getByText(RESTORED)).toBeInTheDocument()
    expect(dirty()).toBe(true)
  })

  it('stays out of the way when nothing was changed', () => {
    open({ initialValues: { a: 3, b: 3 }, initialPraise: 'Alt' }).unmount()
    expect(localStorage.getItem(DRAFTS)).toBeNull()
    open({ initialValues: { a: 3, b: 3 } })
    expect(screen.queryByText(RESTORED)).not.toBeInTheDocument()
    expect(dirty()).toBe(false)
  })

  it('"Verwerfen" goes back to the saved rating', async () => {
    const saved = { initialValues: { a: 5, b: 5 } }
    const first = open(saved)
    await userEvent.click(star('Geruch', 1))
    first.unmount()

    const second = open(saved)
    expect(star('Geruch', 1)).toBeChecked()
    await userEvent.click(screen.getByRole('button', { name: 'Verwerfen' }))
    expect(star('Geruch', 5)).toBeChecked()
    expect(screen.queryByText(RESTORED)).not.toBeInTheDocument()
    expect(dirty()).toBe(false)
    second.unmount()
    expect(localStorage.getItem(DRAFTS)).toBeNull()
  })

  it('is gone once the rating is saved', async () => {
    // Next moves the page on with this error; here a boundary takes its place
    class Moved extends Component<{ children: ReactNode }> {
      state = { moved: false }
      static getDerivedStateFromError = () => ({ moved: true })
      render = () => (this.state.moved ? <p>Nächster Baum</p> : this.props.children)
    }
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const action = () => Promise.reject(Object.assign(new Error('x'), { digest: 'NEXT_REDIRECT;push;/runde/8GXBW5/baum/2?saved=1;303;' }))
    render(
      <Moved>
        <RatingForm action={action} criteria={criteria} initialValues={{ a: 2, b: 2 }} initialPraise="" isLast={false} offline={offline} />
      </Moved>,
    )
    await userEvent.click(star('Geruch', 4))
    expect(localStorage.getItem(DRAFTS)).not.toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Speichern & weiter' }))
    expect(await screen.findByText('Nächster Baum')).toBeInTheDocument()
    expect(localStorage.getItem(DRAFTS)).toBeNull()
    vi.restoreAllMocks()
  })

  it('is no longer needed once the rating waits for network', async () => {
    open({ action: () => Promise.reject(new TypeError('Failed to fetch')), initialValues: { a: 2, b: 2 } })
    await userEvent.click(star('Geruch', 4))
    await userEvent.click(screen.getByRole('button', { name: 'Speichern & weiter' }))
    expect(await screen.findByText(/Wartet auf Netz/)).toBeInTheDocument()
    expect(localStorage.getItem(DRAFTS)).toBeNull()
    expect(dirty()).toBe(false)
  })

  it('puts later changes on top of a rating that waits for network', async () => {
    keepPending(offline.code, { treeId: offline.treeId, position: 1, fields: [['c_a', '4'], ['c_b', '5'], ['praise', '']], savedAt: Date.now() })
    const first = open()
    await userEvent.click(star('Geschmack', 2))
    first.unmount()
    open()
    expect(star('Geruch', 4)).toBeChecked()
    expect(star('Geschmack', 2)).toBeChecked()
  })

  // One mounted form whose props change, as after router.refresh()
  const form = (props: Partial<Parameters<typeof RatingForm>[0]> = {}) => (
    <UnsavedGuardProvider>
      <Probe />
      <RatingForm action={failing} criteria={criteria} initialValues={{}} initialPraise="" isLast={false} offline={offline} {...props} />
    </UnsavedGuardProvider>
  )
  const waiting = { treeId: offline.treeId, position: 1, fields: [['c_a', '4'], ['c_b', '5'], ['praise', '']] as [string, string][], savedAt: Date.now() }
  const beer = () => document.querySelector('input[name=beer]')

  it('an untouched form follows the server and stays clean', () => {
    const view = render(form({ initialBeer: 1 }))
    view.rerender(form({ initialBeer: 3 }))
    expect(beer()).toHaveValue('3')
    expect(dirty()).toBe(false)
    expect(localStorage.getItem(DRAFTS)).toBeNull()
  })

  it('a changed form keeps the guest\'s input when the server has news', async () => {
    const view = render(form({ initialBeer: 1 }))
    await userEvent.click(star('Geruch', 4))
    view.rerender(form({ initialBeer: 3 }))
    expect(star('Geruch', 4)).toBeChecked()
    expect(dirty()).toBe(true)
  })

  it('a rating kept by another tab does not turn this untouched one into a draft', () => {
    render(form({ initialValues: { a: 1, b: 1 } }))
    act(() => void keepPending(offline.code, waiting))
    expect(dirty()).toBe(false)
    expect(localStorage.getItem(DRAFTS)).toBeNull()
  })

  it('counts as unsaved again when the server refuses the waiting rating', () => {
    keepPending(offline.code, waiting)
    const view = render(form())
    expect(dirty()).toBe(false)
    act(() => rejectPending(offline.code, waiting))
    expect(dirty()).toBe(true)
    view.unmount()
    render(form())
    expect(star('Geruch', 4)).toBeChecked()
    expect(star('Geschmack', 5)).toBeChecked()
  })

  it('brings back everything when a refused rating was edited while it waited', async () => {
    keepPending(offline.code, waiting)
    const view = render(form())
    await userEvent.type(screen.getByLabelText(/Dein Lob/), 'Toll')
    view.unmount()
    rejectPending(offline.code, waiting)
    render(form())
    expect(star('Geruch', 4)).toBeChecked()
    expect(screen.getByLabelText(/Dein Lob/)).toHaveValue('Toll')
  })

  it('is not shown to another guest on the same phone', async () => {
    const view = render(form({ offline: { ...offline, guest: 'anna' } }))
    await userEvent.click(star('Geruch', 4))
    view.unmount()
    render(form({ offline: { ...offline, guest: 'ben' } }))
    expect(star('Geruch', 4)).not.toBeChecked()
  })

  it('tapping the star that is already chosen changes nothing', async () => {
    render(form({ initialValues: { a: 4, b: 5 } }))
    await userEvent.click(star('Geruch', 4))
    expect(dirty()).toBe(false)
  })
})
