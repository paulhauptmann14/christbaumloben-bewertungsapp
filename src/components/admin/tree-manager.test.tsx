// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const addTreeAction = vi.fn()
const createPhotoUploadAction = vi.fn()
const confirmPhotoAction = vi.fn()
const deletePhotoAction = vi.fn()
const downscale = vi.fn()
vi.mock('@/app/runde/[code]/admin/actions', () => ({
  addTreeAction: { bind: () => (...args: unknown[]) => addTreeAction(...args) },
  deleteTreeAction: vi.fn(),
  moveTreeAction: vi.fn(),
  updateTreeAction: vi.fn(),
  createPhotoUploadAction: (...args: unknown[]) => createPhotoUploadAction(...args),
  confirmPhotoAction: (...args: unknown[]) => confirmPhotoAction(...args),
  deletePhotoAction: (...args: unknown[]) => deletePhotoAction(...args),
}))
vi.mock('@/lib/photo/downscale', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/photo/downscale')>()),
  downscale: (...args: unknown[]) => downscale(...args),
}))

import { PhotoReadError } from '@/lib/photo/downscale'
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
  const name = screen.getByRole('textbox', { name: 'Baumbesitzer' })
  expect(name).toBeRequired()
  expect(name).toHaveAttribute('aria-required', 'true')
  expect(screen.getByRole('textbox', { name: 'Beschreibung' })).not.toBeRequired()
  // The asterisk is decoration: the label's accessible name stays plain
  const stars = document.querySelectorAll('label [data-slot="required-mark"]')
  expect(stars).toHaveLength(1)
  expect(stars[0]).toHaveAttribute('aria-hidden', 'true')
  expect(stars[0].closest('label')).toHaveTextContent(/^Baumbesitzer$/)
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
  expect(within(form).getByRole('textbox', { name: 'Baumbesitzer' })).toHaveValue('Nordmanntanne')
})

it('links each error text to its field', async () => {
  const fields = { name: 'Baumbesitzer', species: 'Baumart', heightCm: 'Höhe in cm', description: 'Beschreibung' }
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
    'Keine Angabe', 'Nordmanntanne', 'Fichte', 'Blaufichte', 'Nobilistanne', 'Kiefer', 'Douglasie', 'Birke', 'Künstlich', 'Andere',
  ])
  expect(select).not.toBeRequired()
  expect(within(add).getByLabelText('Höhe in cm')).not.toBeRequired()
  expect(screen.getByText('Fichte · 2,20 m')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Baum #1 bearbeiten' }))
  const form = screen.getByRole('button', { name: 'Speichern' }).closest('form')!
  expect(within(form).getByLabelText('Baumart')).toHaveValue('fichte')
  expect(within(form).getByLabelText('Höhe in cm')).toHaveValue('220')
})

describe('photo', () => {
  const jpeg = new Blob([new Uint8Array(10)], { type: 'image/jpeg' })
  const pick = (name = 'baum.jpg') => new File([new Uint8Array(10)], name, { type: 'image/jpeg' })

  beforeEach(() => {
    vi.clearAllMocks()
    URL.createObjectURL = vi.fn(() => 'blob:preview')
    URL.revokeObjectURL = vi.fn()
  })

  it('saves the tree first, then uploads the photo straight to the signed URL', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    downscale.mockResolvedValue(jpeg)
    addTreeAction.mockResolvedValueOnce({ ok: true, treeId: 'new-tree' })
    createPhotoUploadAction.mockResolvedValue({ ok: true, path: 'r/t/f.jpg', token: 'tok', signedUrl: 'https://x.supabase.co/upload?token=tok' })
    confirmPhotoAction.mockResolvedValue({ ok: true })
    const user = userEvent.setup()
    render(<TreeManager code="ABC123" trees={[]} locked={false} />)

    await user.upload(screen.getByLabelText('Foto'), pick())
    expect(await screen.findByAltText('Vorschau des Baumfotos')).toBeInTheDocument()
    await user.type(screen.getByRole('textbox', { name: 'Baumbesitzer' }), 'Nordmann')
    await user.click(screen.getByRole('button', { name: 'Baum hinzufügen' }))

    await waitFor(() => expect(confirmPhotoAction).toHaveBeenCalledWith('ABC123', 'new-tree', 'r/t/f.jpg'))
    expect(createPhotoUploadAction).toHaveBeenCalledWith('ABC123', 'new-tree')
    expect(fetchMock).toHaveBeenCalledWith(
      'https://x.supabase.co/upload?token=tok',
      expect.objectContaining({ method: 'PUT', body: jpeg }),
    )
    // The photo never travels inside the form's own request
    const sent = addTreeAction.mock.calls[0][1] as FormData
    expect([...sent.keys()]).toEqual(['name', 'species', 'heightCm', 'description'])
    vi.unstubAllGlobals()
  })

  it('reports an unreadable file right at selection and keeps saving possible', async () => {
    downscale.mockRejectedValue(new PhotoReadError())
    const user = userEvent.setup()
    render(<TreeManager code="ABC123" trees={[]} locked={false} />)
    await user.upload(screen.getByLabelText('Foto'), pick('baum.heic'))
    expect(
      await screen.findByText('Foto konnte nicht gelesen werden. Versuch es mit einem anderen Foto (JPEG oder PNG).'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Baum hinzufügen' })).toBeEnabled()
    expect(screen.queryByAltText('Vorschau des Baumfotos')).toBeNull()
  })

  it('says so when the tree is saved but the upload fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 500 })))
    downscale.mockResolvedValue(jpeg)
    addTreeAction.mockResolvedValueOnce({ ok: true, treeId: 'new-tree' })
    createPhotoUploadAction.mockResolvedValue({ ok: true, path: 'r/t/f.jpg', token: 'tok', signedUrl: 'https://x.supabase.co/upload?token=tok' })
    const user = userEvent.setup()
    render(<TreeManager code="ABC123" trees={[]} locked={false} />)
    await user.upload(screen.getByLabelText('Foto'), pick())
    await user.type(screen.getByRole('textbox', { name: 'Baumbesitzer' }), 'Nordmann')
    await user.click(screen.getByRole('button', { name: 'Baum hinzufügen' }))
    expect(await screen.findByText(/Baum gespeichert\. Das Foto konnte nicht hochgeladen werden/)).toBeInTheDocument()
    expect(confirmPhotoAction).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })

  const photos = (canDelete = true) => ({
    count: 2,
    photos: [
      { id: 'p1', url: 'https://x.supabase.co/sign/a.jpg?token=t', canDelete },
      { id: 'p2', url: 'https://x.supabase.co/sign/b.jpg?token=t', canDelete },
    ],
  })
  const withPhotos = { id: 'id-1', position: 1, name: 'Nordmann', description: null, species: null, heightCm: null, photoUrl: 'https://x.supabase.co/sign/a.jpg?token=t', gallery: photos() }

  it('shows the title photo and the number of photos in the list, the gallery when editing', async () => {
    const user = userEvent.setup()
    const { container } = render(<TreeManager code="ABC123" trees={[withPhotos]} locked={false} />)
    expect(container.querySelector('li img')).toHaveAttribute('src', withPhotos.photoUrl)
    expect(screen.getByText('2 von 3 Fotos')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Baum #1 bearbeiten' }))
    expect(screen.getByRole('region', { name: 'Fotos von Nordmann' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Foto hinzufügen' })).toBeInTheDocument()
    // The edit form itself has no photo field any more
    const form = screen.getByRole('button', { name: 'Speichern' }).closest('form')!
    expect(within(form).queryByLabelText('Foto')).toBeNull()
  })

  it('lets the organizer delete any photo by its id', async () => {
    deletePhotoAction.mockResolvedValue({ ok: true })
    const user = userEvent.setup()
    render(<TreeManager code="ABC123" trees={[withPhotos]} locked />)
    await user.click(screen.getByRole('button', { name: 'Baum #1 bearbeiten' }))
    await user.click(screen.getByRole('button', { name: 'Foto 2 löschen' }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Löschen' }))
    await waitFor(() => expect(deletePhotoAction).toHaveBeenCalledWith('ABC123', 'p2'))
  })

  it('adds further photos to an existing tree right away', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 200 })))
    downscale.mockResolvedValue(jpeg)
    createPhotoUploadAction.mockResolvedValue({ ok: true, path: 'r/t/f.jpg', token: 'tok', signedUrl: 'https://x.supabase.co/upload?token=tok' })
    confirmPhotoAction.mockResolvedValue({ ok: true })
    const user = userEvent.setup()
    render(<TreeManager code="ABC123" trees={[withPhotos]} locked={false} />)
    await user.click(screen.getByRole('button', { name: 'Baum #1 bearbeiten' }))
    await user.upload(screen.getByLabelText('Foto auswählen'), pick())
    await waitFor(() => expect(confirmPhotoAction).toHaveBeenCalledWith('ABC123', 'id-1', 'r/t/f.jpg'))
    expect(createPhotoUploadAction).toHaveBeenCalledWith('ABC123', 'id-1')
    vi.unstubAllGlobals()
  })

  it('keeps deleting possible after the end, but not adding', async () => {
    const user = userEvent.setup()
    render(<TreeManager code="ABC123" trees={[withPhotos]} locked canAdd={false} />)
    await user.click(screen.getByRole('button', { name: 'Baum #1 bearbeiten' }))
    expect(screen.queryByRole('button', { name: 'Foto hinzufügen' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Foto 1 löschen' })).toBeInTheDocument()
  })
})

it('hides the add form once the round is finished and says why', () => {
  render(<TreeManager code="ABC123" trees={[{ id: 't1', position: 1, name: 'Nordmann', description: null, species: null, heightCm: null }]} locked canAdd={false} />)
  expect(screen.queryByRole('button', { name: 'Baum hinzufügen' })).not.toBeInTheDocument()
  expect(screen.queryByLabelText('Foto')).not.toBeInTheDocument()
  expect(screen.getByText('Die Runde ist beendet. Neue Bäume gehen nicht mehr.')).toBeInTheDocument()
})

it('labels the name field as the tree owner, with an example', () => {
  render(<TreeManager code="ABC123" trees={[]} locked={false} />)
  expect(screen.getByRole('textbox', { name: 'Baumbesitzer' })).toHaveAttribute('placeholder', 'z. B. Familie Huber')
})
