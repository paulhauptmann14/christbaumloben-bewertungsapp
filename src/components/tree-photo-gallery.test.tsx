// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const downscale = vi.fn()
vi.mock('@/lib/photo/downscale', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/photo/downscale')>()),
  downscale: (...args: unknown[]) => downscale(...args),
}))

import { PhotoReadError } from '@/lib/photo/downscale'
import type { TreeGallery } from '@/lib/photo/gallery'
import { TreePhotoGallery } from './tree-photo-gallery'

const photo = (n: number, canDelete = false) => ({ id: `p${n}`, url: `https://x.supabase.co/sign/${n}.jpg`, canDelete })
const jpeg = new Blob([new Uint8Array(10)], { type: 'image/jpeg' })
const pick = () => new File([new Uint8Array(10)], 'baum.jpg', { type: 'image/jpeg' })

const create = vi.fn()
const confirm = vi.fn()
const remove = vi.fn()

function setup(gallery: TreeGallery, canAdd = true) {
  return render(
    <TreePhotoGallery treeName="Nordmann" gallery={gallery} canAdd={canAdd} upload={{ create, confirm }} remove={remove} />,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.unstubAllGlobals()
  downscale.mockResolvedValue(jpeg)
  create.mockResolvedValue({ ok: true, path: 'r/t/f.jpg', token: 'tok', signedUrl: 'https://x.supabase.co/upload?token=tok' })
  confirm.mockResolvedValue({ ok: true })
  remove.mockResolvedValue({ ok: true })
})

it('shows the photos oldest first with the count and the add button', () => {
  setup({ count: 2, photos: [photo(1), photo(2)] })
  const images = screen.getAllByRole('img')
  expect(images.map((img) => img.getAttribute('alt'))).toEqual(['Nordmann', 'Nordmann, Foto 2'])
  expect(images[0]).toHaveAttribute('src', 'https://x.supabase.co/sign/1.jpg')
  // Several photos: a scroll area keyboards can reach
  expect(screen.getByRole('region', { name: 'Fotos von Nordmann' })).toHaveAttribute('tabindex', '0')
  expect(screen.getByText('2 von 3 Fotos')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Foto hinzufügen' })).toBeEnabled()
})

it('offers no add button once the tree has 3 photos, or when adding is over', () => {
  const { unmount } = setup({ count: 3, photos: [photo(1), photo(2), photo(3)] })
  expect(screen.getByText('3 von 3 Fotos')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Foto hinzufügen' })).toBeNull()
  expect(screen.queryByLabelText('Foto auswählen')).toBeNull()
  unmount()
  setup({ count: 1, photos: [photo(1)] }, false)
  expect(screen.queryByRole('button', { name: 'Foto hinzufügen' })).toBeNull()
  expect(screen.getByRole('img', { name: 'Nordmann' })).toBeInTheDocument()
})

it('shows only the add button for a tree without photos', () => {
  setup({ count: 0, photos: [] })
  expect(screen.queryByRole('img')).toBeNull()
  expect(screen.queryByText(/von 3 Fotos/)).toBeNull()
  expect(screen.getByRole('button', { name: 'Foto hinzufügen' })).toBeInTheDocument()
})

it('renders nothing without photos once adding is over', () => {
  const { container } = setup({ count: 0, photos: [] }, false)
  expect(container).toBeEmptyDOMElement()
})

it('uploads a chosen photo straight to the signed URL and confirms its path', async () => {
  const fetchMock = vi.fn(async () => new Response(null, { status: 200 }))
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  setup({ count: 1, photos: [photo(1)] })
  await user.upload(screen.getByLabelText('Foto auswählen'), pick())
  expect(await screen.findByText('Foto hinzugefügt.')).toBeInTheDocument()
  expect(create).toHaveBeenCalledWith()
  expect(fetchMock).toHaveBeenCalledWith(
    'https://x.supabase.co/upload?token=tok',
    expect.objectContaining({ method: 'PUT', body: jpeg }),
  )
  expect(confirm).toHaveBeenCalledWith('r/t/f.jpg')
})

it('says so when the tree filled up meanwhile', async () => {
  create.mockResolvedValue({ ok: false, message: 'Dieser Baum hat schon 3 Fotos.' })
  const user = userEvent.setup()
  setup({ count: 2, photos: [photo(1), photo(2)] })
  await user.upload(screen.getByLabelText('Foto auswählen'), pick())
  expect(await screen.findByText('Dieser Baum hat schon 3 Fotos.')).toBeInTheDocument()
  expect(confirm).not.toHaveBeenCalled()
})

it('reports a file it cannot read', async () => {
  downscale.mockRejectedValue(new PhotoReadError())
  const user = userEvent.setup()
  setup({ count: 0, photos: [] })
  await user.upload(screen.getByLabelText('Foto auswählen'), pick())
  expect(await screen.findByText(/Foto konnte nicht gelesen werden/)).toBeInTheDocument()
  expect(create).not.toHaveBeenCalled()
})

it('does not mark a surrounding form as changed', async () => {
  const onInput = vi.fn()
  vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 200 })))
  const user = userEvent.setup()
  render(
    <div onInput={onInput}>
      <TreePhotoGallery treeName="Nordmann" gallery={{ count: 0, photos: [] }} canAdd upload={{ create, confirm }} remove={remove} />
    </div>,
  )
  await user.upload(screen.getByLabelText('Foto auswählen'), pick())
  await screen.findByText('Foto hinzugefügt.')
  expect(onInput).not.toHaveBeenCalled()
})

it('deletes only photos the viewer may delete, after confirming', async () => {
  const user = userEvent.setup()
  setup({ count: 2, photos: [photo(1), photo(2, true)] })
  expect(screen.queryByRole('button', { name: 'Foto 1 löschen' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Foto 2 löschen' }))
  const dialog = screen.getByRole('alertdialog')
  expect(within(dialog).getByText('Foto löschen?')).toBeInTheDocument()
  await user.click(within(dialog).getByRole('button', { name: 'Löschen' }))
  await waitFor(() => expect(remove).toHaveBeenCalledWith('p2'))
  expect(await screen.findByText('Foto gelöscht.')).toBeInTheDocument()
})

it('shows why a photo could not be deleted', async () => {
  remove.mockResolvedValue({ message: 'Dieses Foto gibt es nicht mehr.' })
  const user = userEvent.setup()
  setup({ count: 1, photos: [photo(1, true)] })
  await user.click(screen.getByRole('button', { name: 'Foto 1 löschen' }))
  await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Löschen' }))
  expect(await screen.findByText('Dieses Foto gibt es nicht mehr.')).toBeInTheDocument()
})
