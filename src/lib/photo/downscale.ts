/** What the guest sees when a photo can't be used (undecodable, HEIC the browser can't open, still too big). */
export const PHOTO_READ_MESSAGE = 'Foto konnte nicht gelesen werden. Versuch es mit einem anderen Foto (JPEG oder PNG).'

/** Long edge of the small version: list rows (48 px boxes) and the table view during the round (200 px wide) */
export const THUMB_EDGE = 400

/** The bucket's file_size_limit (supabase/migrations/…_photos.sql) – the result must fit. */
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024

export class PhotoReadError extends Error {
  constructor() {
    super(PHOTO_READ_MESSAGE)
    this.name = 'PhotoReadError'
  }
}

/** Largest size with the same aspect ratio whose long edge is at most `maxEdge`; never enlarges. */
export function fitWithin(width: number, height: number, maxEdge: number): { width: number; height: number } {
  const longEdge = Math.max(width, height)
  if (longEdge <= maxEdge) return { width, height }
  const factor = maxEdge / longEdge
  return { width: Math.max(1, Math.round(width * factor)), height: Math.max(1, Math.round(height * factor)) }
}

/**
 * Browser only: decodes the photo, scales it so the long edge is at most `maxEdge` px and re-encodes it as JPEG (or PNG for logos, which keeps transparency).
 * Drawing onto a canvas drops all metadata (GPS position, camera, time); the camera's rotation is applied by the
 * decoder (`createImageBitmap` honours EXIF orientation). Throws `PhotoReadError` when the file can't be decoded
 * or encoded, or the result still exceeds the 5 MB bucket limit.
 */
export async function downscale(
  file: Blob,
  maxEdge = 1600,
  quality = 0.8,
  type: 'image/jpeg' | 'image/png' = 'image/jpeg',
): Promise<Blob> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new PhotoReadError()
  }
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height, maxEdge)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new PhotoReadError()
    context.drawImage(bitmap, 0, 0, width, height)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality))
    if (!blob || blob.size > MAX_PHOTO_BYTES) throw new PhotoReadError()
    return blob
  } finally {
    bitmap.close()
  }
}
