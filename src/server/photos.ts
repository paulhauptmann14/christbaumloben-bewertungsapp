import { randomUUID } from 'node:crypto'
import type { Sb } from '@/db/supabase'
import { check } from './errors'
import { getTreeById } from './trees'

export const PHOTO_BUCKET = 'tree-photos'

/** How long a signed photo URL is valid, and how much validity must be left to keep serving it. */
const URL_TTL_SECONDS = 3600
const RENEW_BELOW_SECONDS = 600
/** Storage accepts long lists, but the request body (and the URL list in one response) should stay modest. */
const REMOVE_CHUNK = 100

export class InvalidPhotoPathError extends Error {
  constructor() {
    super('Invalid photo path')
    this.name = 'InvalidPhotoPathError'
  }
}

const photoPrefix = (roundId: string, treeId: string) => `${roundId}/${treeId}/`
/** What createPhotoUpload hands out: `<round>/<tree>/<uuid>.jpg`, nothing nested, no dots in the folders. */
const FILE_NAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$/

function assertOwnPath(roundId: string, treeId: string, path: string): void {
  const prefix = photoPrefix(roundId, treeId)
  if (typeof path !== 'string' || !path.startsWith(prefix) || !FILE_NAME.test(path.slice(prefix.length))) {
    throw new InvalidPhotoPathError()
  }
}

/**
 * A signed upload URL for a new photo of this tree. The browser PUTs the downscaled JPEG straight to
 * Storage (no Supabase client, no key in the browser) and then calls confirmPhoto with the path.
 */
export async function createPhotoUpload(
  sb: Sb,
  roundId: string,
  treeId: string,
): Promise<{ path: string; token: string; signedUrl: string }> {
  if (!(await getTreeById(sb, roundId, treeId))) throw new Error('Tree not found')
  const path = `${photoPrefix(roundId, treeId)}${randomUUID()}.jpg`
  const { data, error } = await sb.storage.from(PHOTO_BUCKET).createSignedUploadUrl(path)
  if (error) throw new Error(error.message)
  return { path, token: data.token, signedUrl: data.signedUrl }
}

/**
 * Makes an uploaded object the tree's photo and deletes the previous one. The path comes from the client,
 * so it has to be one of ours for exactly this round and tree, and the object has to exist.
 */
export async function confirmPhoto(sb: Sb, roundId: string, treeId: string, path: string): Promise<void> {
  assertOwnPath(roundId, treeId, path)
  const tree = await getTreeById(sb, roundId, treeId)
  if (!tree) throw new Error('Tree not found')
  const exists = await sb.storage.from(PHOTO_BUCKET).exists(path)
  if (exists.error || !exists.data) throw new Error('Photo was not uploaded')
  check(await sb.from('tree').update({ photo_path: path }).eq('id', treeId).eq('round_id', roundId))
  if (tree.photoPath && tree.photoPath !== path) await removePhotosQuietly(sb, [tree.photoPath])
}

/** Takes the photo off the tree and deletes the object. */
export async function clearPhoto(sb: Sb, roundId: string, treeId: string): Promise<void> {
  const tree = await getTreeById(sb, roundId, treeId)
  if (!tree?.photoPath) return
  check(await sb.from('tree').update({ photo_path: null }).eq('id', treeId).eq('round_id', roundId))
  await removePhotosQuietly(sb, [tree.photoPath])
}

/** For callers whose row is already updated or deleted: a leftover object is only wasted space, so it must not fail the request. */
export async function removePhotosQuietly(sb: Sb, paths: string[]): Promise<void> {
  try {
    await removePhotos(sb, paths)
  } catch {
    // Counts only – no paths (they contain round and tree IDs) in the logs
    console.error(`photos: could not remove ${paths.length} object(s) from Storage`)
  }
}

/** Deletes objects from Storage; unknown paths are ignored by Storage. Throws if Storage refuses. */
export async function removePhotos(sb: Sb, paths: string[]): Promise<void> {
  const unique = [...new Set(paths.filter((p) => typeof p === 'string' && p !== ''))]
  for (let i = 0; i < unique.length; i += REMOVE_CHUNK) {
    const chunk = unique.slice(i, i + REMOVE_CHUNK)
    const { error } = await sb.storage.from(PHOTO_BUCKET).remove(chunk)
    if (error) throw new Error(error.message)
    for (const path of chunk) urlCache.delete(path)
  }
}

const LIST_PAGE = 100
/** round/tree/file – deeper than that never exists; the limit only guards against runaway listing. */
const MAX_DEPTH = 4

/** All entries directly below a folder of the bucket, page by page (folders have no id in Storage). */
async function listFolder(sb: Sb, folder: string): Promise<{ name: string; isFolder: boolean }[]> {
  const entries: { name: string; isFolder: boolean }[] = []
  for (let offset = 0; ; offset += LIST_PAGE) {
    const { data, error } = await sb.storage.from(PHOTO_BUCKET).list(folder, { limit: LIST_PAGE, offset })
    if (error) throw new Error(error.message)
    for (const item of data) entries.push({ name: item.name, isFolder: item.id === null })
    if (data.length < LIST_PAGE) return entries
  }
}

async function collectObjects(sb: Sb, folder: string, depth: number): Promise<string[]> {
  if (depth > MAX_DEPTH) return []
  const paths: string[] = []
  for (const entry of await listFolder(sb, folder)) {
    const path = `${folder}/${entry.name}`
    if (entry.isFolder) paths.push(...(await collectObjects(sb, path, depth + 1)))
    else paths.push(path)
  }
  return paths
}

/**
 * Removes every object below `<roundId>/` from Storage – also uploads that were never confirmed and
 * therefore have no photo_path in the database. Throws if Storage refuses.
 */
export async function removeRoundPhotos(sb: Sb, roundId: string): Promise<void> {
  await removePhotos(sb, await collectObjects(sb, roundId, 1))
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/**
 * Removes the objects of rounds that no longer exist (the folder name is the round ID). Catches what a
 * purge cannot know from the database rows: unconfirmed uploads of rounds deleted by retention.
 */
export async function removeOrphanedRoundPhotos(sb: Sb): Promise<number> {
  const folders = (await listFolder(sb, '')).filter((e) => e.isFolder && UUID.test(e.name)).map((e) => e.name)
  const orphans: string[] = []
  for (let i = 0; i < folders.length; i += LIST_PAGE) {
    const chunk = folders.slice(i, i + LIST_PAGE)
    const { data, error } = await sb.from('round').select('id').in('id', chunk)
    if (error) throw new Error(error.message)
    const alive = new Set((data ?? []).map((row) => row.id))
    orphans.push(...chunk.filter((id) => !alive.has(id)))
  }
  for (const roundId of orphans) await removeRoundPhotos(sb, roundId)
  return orphans.length
}

// Signed URLs per process. The URL must stay the same while it is valid: the pages refresh every 5 s,
// a new URL on each refresh would make the browser load every photo again.
const urlCache = new Map<string, { url: string; expiresAt: number }>()

export function clearPhotoUrlCache(): void {
  urlCache.clear()
}

/**
 * Signed URLs (valid 1 h) for photo paths, signed in one request. Cached per process and renewed once less
 * than 10 min of validity is left, so a table view that stays open all evening keeps showing its photos.
 * Photos are decoration: when signing fails, the affected photos are missing from the result, not the page.
 * `now` returns milliseconds (injectable for tests).
 */
export async function signedPhotoUrls(
  sb: Sb,
  paths: readonly string[],
  now: () => number = Date.now,
): Promise<Record<string, string>> {
  const wanted = [...new Set(paths.filter((p) => typeof p === 'string' && p !== ''))]
  const t = now()
  for (const [path, entry] of urlCache) if (entry.expiresAt <= t) urlCache.delete(path)

  const usable = (path: string) => {
    const entry = urlCache.get(path)
    return entry !== undefined && entry.expiresAt - t > RENEW_BELOW_SECONDS * 1000
  }
  const stale = wanted.filter((p) => !usable(p))
  if (stale.length > 0) {
    try {
      const { data, error } = await sb.storage.from(PHOTO_BUCKET).createSignedUrls(stale, URL_TTL_SECONDS)
      if (error) throw new Error(error.message)
      for (const item of data) {
        if (item.path && item.signedUrl && !item.error) {
          urlCache.set(item.path, { url: item.signedUrl, expiresAt: t + URL_TTL_SECONDS * 1000 })
        }
      }
    } catch {
      console.error(`photos: could not sign ${stale.length} URL(s)`)
    }
  }

  const urls: Record<string, string> = {}
  for (const path of wanted) {
    const entry = urlCache.get(path)
    // A renewal that failed still serves the old URL while it is valid at all
    if (entry && entry.expiresAt > t) urls[path] = entry.url
  }
  return urls
}

/** Signed photo URLs by tree ID, for trees that have a photo (and could be signed). */
export async function signedPhotoUrlsByTree(
  sb: Sb,
  trees: readonly { id: string; photoPath?: string | null }[],
): Promise<Record<string, string>> {
  const urls = await signedPhotoUrls(sb, trees.flatMap((tree) => (tree.photoPath ? [tree.photoPath] : [])))
  return Object.fromEntries(trees.flatMap((tree) => (tree.photoPath && urls[tree.photoPath] ? [[tree.id, urls[tree.photoPath]]] : [])))
}
