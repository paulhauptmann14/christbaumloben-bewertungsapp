import { randomUUID } from 'node:crypto'
import type { Sb } from '@/db/supabase'
import type { TreeGallery } from '@/lib/photo/gallery'
import { canDeletePhoto, hasPhotoRoom, type PhotoViewer } from '@/lib/runde/rules'
import { countOf, raise, unwrapRequired } from './errors'
import { PHOTO_BUCKET, removePhotosQuietly, signedPhotoUrls, thumbPath } from './photos'
import { PhotoLimitError } from './structure'

/**
 * Tree photos (table tree_photo): up to LIMITS.treePhotos per tree, from the organizer (participant_id null)
 * and the guests. The oldest one is the tree's title photo. Who uploaded a photo never leaves the server:
 * pages only learn whether the viewer may delete it.
 */

export class InvalidPhotoPathError extends Error {
  constructor() {
    super('Invalid photo path')
    this.name = 'InvalidPhotoPathError'
  }
}

type TreePhotoRow = { id: string; tree_id: string; participant_id: string | null; path: string }


/** Who deletes: the organizer any photo of the round, a guest only their own. */
export type PhotoDeleter = { admin: true } | { participantId: string }

const photoPrefix = (roundId: string, treeId: string) => `${roundId}/${treeId}/`
/** What createPhotoUpload hands out as a photo: `<round>/<tree>/<uuid>.jpg`, nothing nested, no dots in the folders. */
const FILE_NAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$/

function assertOwnPath(roundId: string, treeId: string, path: string): void {
  const prefix = photoPrefix(roundId, treeId)
  if (typeof path !== 'string' || !path.startsWith(prefix) || !FILE_NAME.test(path.slice(prefix.length))) {
    throw new InvalidPhotoPathError()
  }
}

/** Refusals of add_tree_photo after which no row points at the uploaded object (it would only take up space). */
const REFUSED = new Set(['photo_limit', 'round_finished', 'tree_gone', 'participant_gone'])

export async function countTreePhotos(sb: Sb, roundId: string, treeId: string): Promise<number> {
  return countOf(
    await sb.from('tree_photo').select('id', { count: 'exact', head: true }).eq('round_id', roundId).eq('tree_id', treeId),
  )
}

/**
 * A signed upload URL for a new photo of this tree. The browser PUTs the downscaled JPEG straight to Storage
 * (no Supabase client, no key in the browser) and then confirms the path (addTreePhoto). A full tree is refused
 * here already (PhotoLimitError), so nobody uploads for nothing; add_tree_photo checks again under a lock.
 */
export async function createPhotoUpload(
  sb: Sb,
  roundId: string,
  treeId: string,
): Promise<{ path: string; token: string; signedUrl: string; thumbUrl?: string }> {
  const [tree, count] = await Promise.all([
    sb.from('tree').select('id').eq('id', treeId).eq('round_id', roundId).maybeSingle(),
    countTreePhotos(sb, roundId, treeId),
  ])
  if (tree.error) raise(tree.error)
  if (!tree.data) throw new Error('Tree not found')
  if (!hasPhotoRoom(count)) throw new PhotoLimitError()
  const path = `${photoPrefix(roundId, treeId)}${randomUUID()}.jpg`
  const bucket = sb.storage.from(PHOTO_BUCKET)
  const [{ data, error }, thumb] = await Promise.all([
    bucket.createSignedUploadUrl(path),
    // The small version for the lists; a photo without one is fine
    bucket.createSignedUploadUrl(thumbPath(path)!),
  ])
  if (error) throw new Error(error.message)
  return { path, token: data.token, signedUrl: data.signedUrl, thumbUrl: thumb.data?.signedUrl }
}

/**
 * Adds an uploaded object to the tree and returns the photo's ID. `participantId`: the guest who uploaded it,
 * null for the organizer. The path comes from the client, so it has to be one of ours for exactly this round
 * and tree, and the object has to exist. When the database refuses (tree full – PhotoLimitError –, round
 * finished – RoundFinishedError –, tree or guest gone), the object is removed again.
 */
export async function addTreePhoto(
  sb: Sb,
  roundId: string,
  treeId: string,
  participantId: string | null,
  path: string,
): Promise<string> {
  assertOwnPath(roundId, treeId, path)
  const exists = await sb.storage.from(PHOTO_BUCKET).exists(path)
  if (exists.error || !exists.data) throw new Error('Photo was not uploaded')
  const { data, error } = await sb.rpc('add_tree_photo', {
    p_round_id: roundId,
    p_tree_id: treeId,
    p_participant_id: participantId,
    p_path: path,
  })
  if (error) {
    if (REFUSED.has(error.message)) await removePhotosQuietly(sb, [path])
    raise(error)
  }
  return data as string
}

/** Deletes a photo (row, then object). False when there is no such photo this deleter may delete. */
export async function deleteTreePhoto(sb: Sb, roundId: string, photoId: string, by: PhotoDeleter): Promise<boolean> {
  let query = sb.from('tree_photo').delete().eq('id', photoId).eq('round_id', roundId)
  if ('participantId' in by) query = query.eq('participant_id', by.participantId)
  else if (by.admin !== true) return false
  const deleted = unwrapRequired(await query.select('path'))
  if (deleted.length === 0) return false
  await removePhotosQuietly(sb, deleted.map((row) => row.path))
  return true
}

/** The photos of a round (or of one tree), oldest first – the first of each tree is its title photo. */
async function listTreePhotoRows(sb: Sb, roundId: string, treeId?: string): Promise<TreePhotoRow[]> {
  let query = sb.from('tree_photo').select('id, tree_id, participant_id, path').eq('round_id', roundId)
  if (treeId !== undefined) query = query.eq('tree_id', treeId)
  return unwrapRequired(await query.order('created_at', { ascending: true }).order('id', { ascending: true }))
}

/** Storage paths of a tree's or a guest's photos (to remove the objects once the rows cascade away). */
export async function treePhotoPaths(
  sb: Sb,
  roundId: string,
  of: { treeId: string } | { participantId: string },
): Promise<string[]> {
  const [column, value] = 'treeId' in of ? (['tree_id', of.treeId] as const) : (['participant_id', of.participantId] as const)
  const rows = unwrapRequired(
    await sb.from('tree_photo').select('path').eq('round_id', roundId).eq(column, value).order('created_at', { ascending: true }),
  )
  return rows.map((row) => row.path)
}

/** Storage path of each tree's title photo (its oldest), by tree ID. */
async function titlePaths(sb: Sb, roundId: string): Promise<Map<string, string>> {
  const titles = new Map<string, string>()
  for (const row of await listTreePhotoRows(sb, roundId)) if (!titles.has(row.tree_id)) titles.set(row.tree_id, row.path)
  return titles
}

/**
 * Signed URL of the small version of each tree's title photo, by tree ID – for list rows, where 30 full photos
 * would be 10 MB. Falls back to the photo itself (older photos have no small version).
 */
export async function titleThumbUrls(sb: Sb, roundId: string): Promise<Record<string, string>> {
  const titles = await titlePaths(sb, roundId)
  if (titles.size === 0) return {}
  const urls = await signedPhotoUrls(sb, [...titles.values()].flatMap((path) => [thumbPath(path) ?? path, path]))
  return Object.fromEntries(
    [...titles].flatMap(([treeId, path]) => {
      const url = urls[thumbPath(path) ?? path] ?? urls[path]
      return url ? [[treeId, url]] : []
    }),
  )
}

/** Signed URL of each tree's title photo (its oldest), by tree ID – for the places that show one large photo. */
export async function titlePhotoUrls(sb: Sb, roundId: string): Promise<Record<string, string>> {
  const titles = await titlePaths(sb, roundId)
  if (titles.size === 0) return {}
  const urls = await signedPhotoUrls(sb, [...titles.values()])
  return Object.fromEntries([...titles].flatMap(([treeId, path]) => (urls[path] ? [[treeId, urls[path]]] : [])))
}

/** All photos per tree (of the round, or of one tree), oldest first, with what the viewer may delete. */
export async function photoGalleries(
  sb: Sb,
  roundId: string,
  viewer: PhotoViewer,
  treeId?: string,
): Promise<Record<string, TreeGallery>> {
  const rows = await listTreePhotoRows(sb, roundId, treeId)
  const urls = rows.length > 0 ? await signedPhotoUrls(sb, rows.map((row) => row.path)) : {}
  const galleries: Record<string, TreeGallery> = {}
  for (const row of rows) {
    const gallery = (galleries[row.tree_id] ??= { count: 0, photos: [] })
    gallery.count++
    const url = urls[row.path]
    if (url) gallery.photos.push({ id: row.id, url, canDelete: canDeletePhoto(viewer, row.participant_id) })
  }
  return galleries
}

/** Storage path of a tree's title photo (its oldest), or null – for the Steckbrief image. */
export async function titlePhotoPath(sb: Sb, roundId: string, treeId: string): Promise<string | null> {
  return (await listTreePhotoRows(sb, roundId, treeId))[0]?.path ?? null
}

/**
 * A photo as a JPEG data URL for an image rendered on the server (ImageResponse can't fetch private URLs).
 * The photo is decoration there: any failure gives null and the image is made without it.
 */
export async function downloadPhotoDataUrl(sb: Sb, path: string): Promise<string | null> {
  try {
    const { data, error } = await sb.storage.from(PHOTO_BUCKET).download(path)
    if (error || !data) return null
    return `data:image/jpeg;base64,${Buffer.from(await data.arrayBuffer()).toString('base64')}`
  } catch {
    console.error('tree-photos: could not download a title photo for the Steckbrief')
    return null
  }
}
