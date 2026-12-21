// Browser helper, loaded on demand by <PhotoZipButton> (it brings the zip library along).
import { zipSync } from 'fflate'

export type ZipPhoto = { name: string; url: string }

const PARALLEL = 4

/**
 * Fetches the photos from their signed URLs and packs them. In the browser, not on the server: a round's photos
 * easily pass Vercel's 4.5 MB response limit. Any missing photo fails the whole archive – better than one that
 * silently lacks a picture shortly before the round is deleted.
 */
export async function zipPhotos(
  photos: ZipPhoto[],
  onProgress: (done: number) => void,
  fetcher: (url: string) => Promise<Response> = (url) => fetch(url),
): Promise<Uint8Array<ArrayBuffer>> {
  const files: Record<string, Uint8Array> = {}
  let done = 0
  let next = 0
  const worker = async () => {
    while (next < photos.length) {
      const { name, url } = photos[next++]
      const res = await fetcher(url)
      if (!res.ok) throw new Error(`Photo request failed with ${res.status}`)
      files[name] = new Uint8Array(await res.arrayBuffer())
      onProgress(++done)
    }
  }
  await Promise.all(Array.from({ length: PARALLEL }, worker))
  // JPEGs don't get any smaller: store them as they are
  return zipSync(files, { level: 0 })
}
