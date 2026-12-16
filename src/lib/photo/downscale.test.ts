// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { downscale, fitWithin, PhotoReadError, PHOTO_READ_MESSAGE } from './downscale'

type Drawn = { width: number; height: number }

/** Browser APIs jsdom lacks: a decoder (createImageBitmap) and a canvas that records what it was asked to draw. */
function mockBrowser({ source, blobSize = 1000, toBlobNull = false }: { source: Drawn | 'undecodable'; blobSize?: number; toBlobNull?: boolean }) {
  const close = vi.fn()
  const createImageBitmap = vi.fn(async () => {
    if (source === 'undecodable') throw new DOMException('The source image could not be decoded.', 'InvalidStateError')
    return { width: source.width, height: source.height, close }
  })
  vi.stubGlobal('createImageBitmap', createImageBitmap)

  const drawImage = vi.fn()
  const toBlob = vi.fn((cb: BlobCallback, type?: string, quality?: number) => {
    void quality
    cb(toBlobNull ? null : new Blob([new Uint8Array(blobSize)], { type }))
  })
  const canvases: { width: number; height: number }[] = []
  const realCreate = document.createElement.bind(document)
  vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
    if (tag !== 'canvas') return realCreate(tag)
    const canvas = { width: 0, height: 0, getContext: () => ({ drawImage }), toBlob }
    canvases.push(canvas)
    return canvas as unknown as HTMLCanvasElement
  }) as typeof document.createElement)
  return { createImageBitmap, drawImage, toBlob, canvases, close }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const file = () => new File([new Uint8Array(10)], 'baum.heic', { type: 'image/heic' })

describe('fitWithin', () => {
  it('scales the long edge down to the maximum and keeps the aspect ratio', () => {
    expect(fitWithin(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 })
    expect(fitWithin(3000, 4000, 1600)).toEqual({ width: 1200, height: 1600 })
    expect(fitWithin(3000, 3000, 1600)).toEqual({ width: 1600, height: 1600 })
  })

  it('never enlarges', () => {
    expect(fitWithin(800, 600, 1600)).toEqual({ width: 800, height: 600 })
    expect(fitWithin(1600, 1000, 1600)).toEqual({ width: 1600, height: 1000 })
  })

  it('rounds to whole pixels and never produces an empty side', () => {
    expect(fitWithin(5000, 3333, 1600)).toEqual({ width: 1600, height: 1067 })
    expect(fitWithin(10000, 2, 1600)).toEqual({ width: 1600, height: 1 })
  })
})

describe('downscale', () => {
  it('rejects undecodable file', async () => {
    mockBrowser({ source: 'undecodable' })
    const error = await downscale(file()).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(PhotoReadError)
    expect((error as Error).message).toBe('Foto konnte nicht gelesen werden. Versuch es mit einem anderen Foto (JPEG oder PNG).')
    expect((error as Error).message).toBe(PHOTO_READ_MESSAGE)
  })

  it('keeps aspect ratio with long edge 1600', async () => {
    const { canvases, drawImage, toBlob, close } = mockBrowser({ source: { width: 4032, height: 3024 } })
    const blob = await downscale(file())
    expect(canvases[0]).toMatchObject({ width: 1600, height: 1200 })
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 1600, 1200)
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/jpeg', 0.8)
    expect(blob.type).toBe('image/jpeg')
    expect(close).toHaveBeenCalled()
  })

  it('keeps a portrait photo in portrait', async () => {
    const { canvases } = mockBrowser({ source: { width: 3024, height: 4032 } })
    await downscale(file())
    expect(canvases[0]).toMatchObject({ width: 1200, height: 1600 })
  })

  it('does not enlarge a small photo', async () => {
    const { canvases } = mockBrowser({ source: { width: 640, height: 480 } })
    await downscale(file())
    expect(canvases[0]).toMatchObject({ width: 640, height: 480 })
  })

  it('rejects a result over 5 MB with the same kind of error', async () => {
    mockBrowser({ source: { width: 1000, height: 1000 }, blobSize: 5 * 1024 * 1024 + 1 })
    await expect(downscale(file())).rejects.toBeInstanceOf(PhotoReadError)
  })

  it('rejects when the browser cannot encode the canvas', async () => {
    mockBrowser({ source: { width: 1000, height: 1000 }, toBlobNull: true })
    await expect(downscale(file())).rejects.toBeInstanceOf(PhotoReadError)
  })

  it('encodes in the requested type and size (logo: PNG, 512 px)', async () => {
    const { canvases, toBlob } = mockBrowser({ source: { width: 2000, height: 1000 } })
    const blob = await downscale(file(), 512, 0.8, 'image/png')
    expect(canvases[0]).toMatchObject({ width: 512, height: 256 })
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/png', 0.8)
    expect(blob.type).toBe('image/png')
  })
})
