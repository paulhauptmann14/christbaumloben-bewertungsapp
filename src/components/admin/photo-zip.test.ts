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
