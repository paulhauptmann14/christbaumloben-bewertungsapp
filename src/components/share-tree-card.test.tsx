// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ShareTreeCard } from './share-tree-card'

const URL_2 = '/runde/8GXBW5/ergebnis/baum/2/image'

const imageResponse = () => ({
  ok: true,
  status: 200,
  headers: new Headers({ 'content-type': 'image/png', 'content-disposition': 'inline; filename="runde-baum-2.png"' }),
  blob: async () => new Blob(['png'], { type: 'image/png' }),
})

function stubShare({ canShare, share }: { canShare?: (data: ShareData) => boolean; share?: (data: ShareData) => Promise<void> }) {
  Object.defineProperty(navigator, 'canShare', { value: canShare, configurable: true })
  Object.defineProperty(navigator, 'share', { value: share, configurable: true })
}
const canShareFiles = (data: ShareData) => Boolean(data.files?.length)

let createObjectURL: ReturnType<typeof vi.fn>
beforeEach(() => {
  createObjectURL = vi.fn(() => 'blob:mock')
  Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true })
  Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  stubShare({})
})

const renderButton = () => {
  render(<ShareTreeCard code="8GXBW5" position={2} treeName="Nordmann" />)
  return screen.getByRole('button', { name: /^Steckbrief teilen – Nordmann$/ })
}

it('loads the tree’s image on the tap and hands it to the share sheet', async () => {
  const fetchMock = vi.fn(async () => imageResponse())
  vi.stubGlobal('fetch', fetchMock)
  const share = vi.fn<(data: ShareData) => Promise<void>>(async () => {})
  stubShare({ canShare: canShareFiles, share })

  await userEvent.click(renderButton())
  expect(fetchMock).toHaveBeenCalledWith(URL_2, expect.anything())
  await waitFor(() => expect(share).toHaveBeenCalledTimes(1))
  expect(share.mock.calls[0][0].files![0].name).toBe('runde-baum-2.png')
  expect(createObjectURL).not.toHaveBeenCalled()
})

it('downloads the image where the share sheet takes no files', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => imageResponse()))
  await userEvent.click(renderButton())
  await waitFor(() => expect(createObjectURL).toHaveBeenCalledTimes(1))
})

it('keeps the image when the share sheet refuses the late tap, and shares it on the next one', async () => {
  const fetchMock = vi.fn(async () => imageResponse())
  vi.stubGlobal('fetch', fetchMock)
  const share = vi
    .fn<(data: ShareData) => Promise<void>>()
    .mockRejectedValueOnce(new DOMException('late', 'NotAllowedError'))
    .mockResolvedValueOnce(undefined)
  stubShare({ canShare: canShareFiles, share })

  await userEvent.click(renderButton())
  const ready = await screen.findByRole('button', { name: /Steckbrief bereit – jetzt teilen/ })
  await userEvent.click(ready)
  await waitFor(() => expect(share).toHaveBeenCalledTimes(2))
  expect(fetchMock).toHaveBeenCalledTimes(1)
  expect(createObjectURL).not.toHaveBeenCalled()
  expect(await screen.findByRole('button', { name: /^Steckbrief teilen/ })).toBeTruthy()
})

it('says so when the image fails', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500 })))
  await userEvent.click(renderButton())
  expect(await screen.findByText('Das Bild ging nicht. Versuch es noch einmal.')).toBeTruthy()
})
