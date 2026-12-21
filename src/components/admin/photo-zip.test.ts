import { unzipSync } from 'fflate'
import { expect, it, vi } from 'vitest'
import { zipPhotos } from './photo-zip'

it('packs every photo under its name and reports progress', async () => {
  const fetcher = vi.fn(async (url: string) => new Response(new Uint8Array([url.length])))
  const progress: number[] = []
  const zip = await zipPhotos([{ name: '01-huber-1.jpg', url: 'a' }, { name: '02-maier-1.jpg', url: 'bb' }], (n) => progress.push(n), fetcher)
  expect(Object.fromEntries(Object.entries(unzipSync(zip)).map(([k, v]) => [k, [...v]]))).toEqual({
    '01-huber-1.jpg': [1],
    '02-maier-1.jpg': [2],
  })
  expect(progress).toEqual([1, 2])
})

it('fails as a whole when a photo is missing: no archive that silently lacks one', async () => {
  const fetcher = vi.fn(async () => new Response(null, { status: 400 }))
  await expect(zipPhotos([{ name: 'a.jpg', url: 'a' }], () => {}, fetcher)).rejects.toThrow()
})

it('stops at the first missing photo: no more requests, no late progress', async () => {
  const photos = Array.from({ length: 12 }, (_, i) => ({ name: `${i}.jpg`, url: String(i) }))
  const fetcher = vi.fn(async (url: string) => {
    if (url !== '0') await new Promise((resolve) => setTimeout(resolve, 5))
    return new Response(new Uint8Array([1]), { status: url === '0' ? 400 : 200 })
  })
  const onProgress = vi.fn()
  await expect(zipPhotos(photos, onProgress, fetcher)).rejects.toThrow()
  await new Promise((resolve) => setTimeout(resolve, 60))
  expect(onProgress).not.toHaveBeenCalled()
  expect(fetcher).toHaveBeenCalledTimes(4)
})
