import type { ActionState, PhotoUpload } from '@/lib/action-state'

/** The server steps of one photo upload, bound to a tree (organizer or guest actions). */
export type PhotoUploadSteps = {
  /** Step 1: a signed upload URL (or why not) */
  create: () => Promise<PhotoUpload>
  /** Step 3: the object at `path` becomes a photo of the tree */
  confirm: (path: string) => Promise<ActionState>
}

export const UPLOAD_FAILED = 'Das Foto konnte nicht hochgeladen werden. Versuch es noch einmal.'

/**
 * Uploads an already downscaled JPEG: signed URL from the server, the browser PUTs the file straight to Storage
 * (no Supabase client, no key), then the server confirms it. Resolves to an error text, or null when it worked.
 */
export async function uploadPhoto(blob: Blob, steps: PhotoUploadSteps): Promise<string | null> {
  const upload = await steps.create().catch(() => null)
  if (!upload) return UPLOAD_FAILED
  if (!upload.ok) return upload.message
  const put = await fetch(upload.signedUrl, {
    method: 'PUT',
    headers: { 'content-type': 'image/jpeg', 'cache-control': 'max-age=3600' },
    body: blob,
  }).catch(() => null)
  if (!put?.ok) return UPLOAD_FAILED
  const confirmed = await steps.confirm(upload.path).catch(() => null)
  if (!confirmed) return UPLOAD_FAILED
  return confirmed.message ?? null
}
