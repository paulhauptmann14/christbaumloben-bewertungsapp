// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { clearLogoAction, confirmLogoAction, createLogoUploadAction } from '@/app/runde/[code]/admin/actions'
import { downscale, PhotoReadError } from '@/lib/photo/downscale'
import { RoundLogoInput } from './round-logo-input'

vi.mock('@/app/runde/[code]/admin/actions', () => ({
  createLogoUploadAction: vi.fn(),
  confirmLogoAction: vi.fn(),
  clearLogoAction: vi.fn(),
}))
vi.mock('@/lib/photo/downscale', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/photo/downscale')>()),
  downscale: vi.fn(),
}))

const file = () => new File([new Uint8Array(10)], 'logo.png', { type: 'image/png' })

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:preview'), revokeObjectURL: vi.fn() }))
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true })))
  vi.mocked(downscale).mockResolvedValue(new Blob(['x'], { type: 'image/png' }))
  vi.mocked(createLogoUploadAction).mockResolvedValue({ ok: true, path: 'r/logo/u.png', token: 't', signedUrl: 'https://up' })
  vi.mocked(confirmLogoAction).mockResolvedValue({ ok: true })
  vi.mocked(clearLogoAction).mockResolvedValue({ ok: true })
})

it('without a logo: offers to choose one, no preview, no remove button', () => {
  render(<RoundLogoInput code="8GXBW5" currentUrl={null} />)
  expect(screen.getByLabelText('Logo (optional)')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Logo auswählen' })).toBeInTheDocument()
  expect(screen.queryByRole('img')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Entfernen' })).toBeNull()
})

it('with a logo: shows the preview with Ändern and Entfernen', () => {
  render(<RoundLogoInput code="8GXBW5" currentUrl="https://x/logo.png" />)
  expect(screen.getByRole('img', { name: 'Vorschau des Logos' })).toHaveAttribute('src', 'https://x/logo.png')
  expect(screen.getByRole('button', { name: 'Ändern' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Entfernen' })).toBeInTheDocument()
})

it('Entfernen clears the logo and drops the preview', async () => {
  const user = userEvent.setup()
  render(<RoundLogoInput code="8GXBW5" currentUrl="https://x/logo.png" />)
  await user.click(screen.getByRole('button', { name: 'Entfernen' }))
  expect(clearLogoAction).toHaveBeenCalledWith('8GXBW5')
  await waitFor(() => expect(screen.queryByRole('img')).toBeNull())
  expect(screen.getByRole('button', { name: 'Logo auswählen' })).toBeInTheDocument()
})

it('a chosen file is shrunk to 512 px PNG, uploaded to the signed URL and confirmed', async () => {
  const user = userEvent.setup()
  render(<RoundLogoInput code="8GXBW5" currentUrl={null} />)
  await user.upload(screen.getByLabelText('Logo (optional)'), file())
  await waitFor(() => expect(confirmLogoAction).toHaveBeenCalledWith('8GXBW5', 'r/logo/u.png'))
  expect(downscale).toHaveBeenCalledWith(expect.any(File), 512, 0.9, 'image/png')
  expect(fetch).toHaveBeenCalledWith('https://up', expect.objectContaining({ method: 'PUT', headers: expect.objectContaining({ 'content-type': 'image/png' }) }))
  expect(await screen.findByRole('img', { name: 'Vorschau des Logos' })).toHaveAttribute('src', 'blob:preview')
})

it('an unreadable file shows the message and uploads nothing', async () => {
  vi.mocked(downscale).mockRejectedValue(new PhotoReadError())
  const user = userEvent.setup()
  render(<RoundLogoInput code="8GXBW5" currentUrl={null} />)
  await user.upload(screen.getByLabelText('Logo (optional)'), file())
  expect(await screen.findByText(/Logo konnte nicht gelesen werden/)).toBeInTheDocument()
  expect(createLogoUploadAction).not.toHaveBeenCalled()
})

it('a failed upload shows an error and keeps the old state', async () => {
  vi.mocked(fetch).mockResolvedValue({ ok: false } as never)
  const user = userEvent.setup()
  render(<RoundLogoInput code="8GXBW5" currentUrl={null} />)
  await user.upload(screen.getByLabelText('Logo (optional)'), file())
  expect(await screen.findByText(/Logo konnte nicht hochgeladen werden/)).toBeInTheDocument()
  expect(confirmLogoAction).not.toHaveBeenCalled()
  expect(screen.queryByRole('img')).toBeNull()
})

it('keeps the hidden file input 1 px wide (no full-width box that pushes the page sideways)', () => {
  render(<RoundLogoInput code="8GXBW5" currentUrl={null} />)
  const input = screen.getByLabelText('Logo (optional)')
  expect(input).toHaveClass('sr-only')
  expect(input).not.toHaveClass('w-full')
})

it('says so when there is no network, for a new logo and for removing one', async () => {
  vi.mocked(createLogoUploadAction).mockRejectedValue(new TypeError('Failed to fetch'))
  vi.mocked(clearLogoAction).mockRejectedValue(new TypeError('Failed to fetch'))
  render(<RoundLogoInput code="8GXBW5" currentUrl="https://x/logo.png" />)
  fireEvent.change(screen.getByLabelText('Logo (optional)'), { target: { files: [new File(['x'], 'l.png', { type: 'image/png' })] } })
  expect(await screen.findByText(/konnte nicht hochgeladen werden/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Entfernen' }))
  expect(await screen.findByText(/konnte nicht entfernt werden/)).toBeInTheDocument()
})
