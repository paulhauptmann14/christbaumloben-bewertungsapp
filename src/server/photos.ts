import type { Sb } from '@/db/supabase'

export const PHOTO_BUCKET = 'tree-photos'

/** How long a signed photo URL is valid, and how much validity must be left to keep serving it. */
const URL_TTL_SECONDS = 3600
const RENEW_BELOW_SECONDS = 600
/** Storage accepts long lists, but the request body (and the URL list in one response) should stay modest. */
const REMOVE_CHUNK = 100

const TREE_PHOTO = /\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$/

/**
 * Where the small version of a tree photo lives: `<uuid>.jpg` → `<uuid>-thumb.jpg`. No column for it: older
 * photos have none, and lists then show the photo itself. null for anything that is not a tree photo (logos).
 */
export function thumbPath(path: string): string | null {
  return TREE_PHOTO.test(path) ? path.replace(/\.jpg$/, '-thumb.jpg') : null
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

/** Deletes objects from Storage, tree photos with their small version; unknown paths are ignored by Storage. Throws if Storage refuses. */
export async function removePhotos(sb: Sb, paths: string[]): Promise<void> {
  const given = paths.filter((p) => typeof p === 'string' && p !== '')
  const unique = [...new Set(given.flatMap((p) => [p, thumbPath(p) ?? p]))]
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
 * therefore have no tree_photo row. Throws if Storage refuses.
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
/** Objects Storage doesn't have (small versions of older photos), so that not every refresh asks again */
const missingUntil = new Map<string, number>()

export function clearPhotoUrlCache(): void {
  urlCache.clear()
  missingUntil.clear()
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
  for (const [path, until] of missingUntil) if (until <= t) missingUntil.delete(path)

  const usable = (path: string) => {
    const entry = urlCache.get(path)
    return entry !== undefined && entry.expiresAt - t > RENEW_BELOW_SECONDS * 1000
  }
  const stale = wanted.filter((p) => !usable(p) && !missingUntil.has(p))
  if (stale.length > 0) {
    try {
      const { data, error } = await sb.storage.from(PHOTO_BUCKET).createSignedUrls(stale, URL_TTL_SECONDS)
      if (error) throw new Error(error.message)
      for (const item of data) {
        if (item.path && item.signedUrl && !item.error) {
          urlCache.set(item.path, { url: item.signedUrl, expiresAt: t + URL_TTL_SECONDS * 1000 })
        } else if (item.path && item.error) {
          missingUntil.set(item.path, t + RENEW_BELOW_SECONDS * 1000)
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
