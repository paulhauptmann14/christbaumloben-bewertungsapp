import { randomUUID } from 'node:crypto'
import type { Sb } from '@/db/supabase'
import { check, unwrap } from './errors'
import { PHOTO_BUCKET, removePhotosQuietly, signedPhotoUrls } from './photos'

export class InvalidLogoPathError extends Error {
  constructor() {
    super('Invalid logo path')
    this.name = 'InvalidLogoPathError'
  }
}

const logoPrefix = (roundId: string) => `${roundId}/logo/`
/** What createLogoUpload hands out: `<round>/logo/<uuid>.png`, nothing nested. */
const FILE_NAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.png$/

/** Whether `path` is a logo path of exactly this round (the path comes from the client). */
export function isLogoPath(roundId: string, path: unknown): path is string {
  if (typeof path !== 'string') return false
  const prefix = logoPrefix(roundId)
  return path.startsWith(prefix) && FILE_NAME.test(path.slice(prefix.length))
}

/**
 * A signed upload URL for a new logo. Like photos: the browser PUTs the downscaled PNG straight to Storage
 * and then calls confirmLogo with the path.
 */
export async function createLogoUpload(
  sb: Sb,
  roundId: string,
): Promise<{ path: string; token: string; signedUrl: string }> {
  const path = `${logoPrefix(roundId)}${randomUUID()}.png`
  const { data, error } = await sb.storage.from(PHOTO_BUCKET).createSignedUploadUrl(path)
  if (error) throw new Error(error.message)
  return { path, token: data.token, signedUrl: data.signedUrl }
}

async function currentLogoPath(sb: Sb, roundId: string): Promise<string | null | undefined> {
  const row = unwrap(await sb.from('round').select('id, logo_path').eq('id', roundId).maybeSingle())
  return row ? row.logo_path : undefined
}

/** Makes an uploaded object the round's logo and deletes the previous one. */
export async function confirmLogo(sb: Sb, roundId: string, path: string): Promise<void> {
  if (!isLogoPath(roundId, path)) throw new InvalidLogoPathError()
  const previous = await currentLogoPath(sb, roundId)
  if (previous === undefined) throw new Error('Round not found')
  const exists = await sb.storage.from(PHOTO_BUCKET).exists(path)
  if (exists.error || !exists.data) throw new Error('Logo was not uploaded')
  check(await sb.from('round').update({ logo_path: path }).eq('id', roundId))
  if (previous && previous !== path) await removePhotosQuietly(sb, [previous])
}

/** Takes the logo off the round and deletes the object. */
export async function clearLogo(sb: Sb, roundId: string): Promise<void> {
  const previous = await currentLogoPath(sb, roundId)
  if (!previous) return
  check(await sb.from('round').update({ logo_path: null }).eq('id', roundId))
  await removePhotosQuietly(sb, [previous])
}

/**
 * The logo as a PNG data URL for the share image (ImageResponse can't fetch private URLs). The logo is
 * decoration: any failure gives null and the image is made without it.
 */
export async function downloadLogo(sb: Sb, path: string): Promise<string | null> {
  try {
    const { data, error } = await sb.storage.from(PHOTO_BUCKET).download(path)
    if (error || !data) return null
    return `data:image/png;base64,${Buffer.from(await data.arrayBuffer()).toString('base64')}`
  } catch {
    console.error('logo: could not download the logo for the share image')
    return null
  }
}

/** Signed URL of the round's logo, or null (no logo, or signing failed – the logo is decoration, the page works without it). */
export async function roundLogoUrl(sb: Sb, round: { logoPath: string | null }): Promise<string | null> {
  if (!round.logoPath) return null
  return (await signedPhotoUrls(sb, [round.logoPath]))[round.logoPath] ?? null
}
