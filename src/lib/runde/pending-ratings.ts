import type { ActionState } from '@/lib/action-state'
import { MISSING_STARS_FIELD_ERROR, missingStarsMessage } from '@/lib/runde/missing-stars'

/**
 * A rating saved on the phone while there was no network, waiting to be sent with the same
 * checks as a normal save. Pure logic: reading and writing localStorage is the caller's job.
 */
export type PendingRating = {
  /** Bound argument of the save: the tree's ID … */
  treeId: string
  /** … and the number the page showed ("Baum #n"), so the server can refuse a moved tree */
  position: number
  /** The form fields the save reads, as [name, value] */
  fields: [string, string][]
  /** Date.now() of the save on the phone */
  savedAt: number
  /** Where the rating goes when the server refuses it: back to the guest's drafts */
  draftKey?: string
}

/** Older ones are dropped on load – a rating from yesterday's cellar shouldn't arrive tonight. */
export const PENDING_MAX_AGE_MS = 24 * 60 * 60 * 1000

/** One queue per round (localStorage key). */
export function pendingKey(code: string): string {
  return `cb_pending_ratings:${code}`
}

// What saveRatingAction reads besides the stars (c_<criterion id>)
const FIELD_NAMES = new Set(['praise', 'beer', 'schnaps', 'beerName', 'schnapsName'])
const isRatingField = (name: string) => name.startsWith('c_') || FIELD_NAMES.has(name)

/** Exactly the fields the save needs – nothing React or the browser adds, no files. */
export function ratingFields(fd: FormData): [string, string][] {
  const fields: [string, string][] = []
  for (const [name, value] of fd.entries()) {
    if (typeof value === 'string' && isRatingField(name)) fields.push([name, value])
  }
  return fields
}

export function toFormData(fields: [string, string][]): FormData {
  const fd = new FormData()
  for (const [name, value] of fields) fd.append(name, value)
  return fd
}

/** A newer save of the same tree replaces the queued one. */
export function upsertPending(queue: PendingRating[], entry: PendingRating): PendingRating[] {
  return [...queue.filter((p) => p.treeId !== entry.treeId), entry]
}

/** With `savedAt`: only that very save (a newer one that came in meanwhile stays). */
export function removePending(queue: PendingRating[], treeId: string, savedAt?: number): PendingRating[] {
  const next = queue.filter((p) => p.treeId !== treeId || (savedAt !== undefined && p.savedAt !== savedAt))
  return next.length === queue.length ? queue : next
}

function isPendingRating(value: unknown): value is PendingRating {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Record<string, unknown>
  return (
    typeof v.treeId === 'string' &&
    Number.isInteger(v.position) &&
    (v.position as number) > 0 &&
    Number.isFinite(v.savedAt) &&
    (v.draftKey === undefined || typeof v.draftKey === 'string') &&
    Array.isArray(v.fields) &&
    v.fields.every(
      (f) => Array.isArray(f) && f.length === 2 && typeof f[0] === 'string' && typeof f[1] === 'string',
    )
  )
}

/** The stored queue without broken, foreign or expired entries; one (the newest) per tree. */
export function parseQueue(raw: string | null, now: number): PendingRating[] {
  if (!raw) return []
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return []
  }
  if (!Array.isArray(data)) return []
  const newest = new Map<string, PendingRating>()
  for (const item of data) {
    if (!isPendingRating(item) || now - item.savedAt > PENDING_MAX_AGE_MS) continue
    const known = newest.get(item.treeId)
    if (!known || item.savedAt > known.savedAt) newest.set(item.treeId, item)
  }
  return [...newest.values()]
}

export function serializeQueue(queue: PendingRating[]): string {
  return JSON.stringify(queue.map(({ treeId, position, fields, savedAt, draftKey }) => ({ treeId, position, fields, savedAt, draftKey })))
}

/**
 * Before keeping a rating on the phone: every main criterion needs stars, the same answer the
 * server would give – so nothing waits for hours only to be refused as incomplete.
 */
export function checkMainStars(fd: FormData, mainCriteria: { id: string; name: string }[]): ActionState | null {
  const missing = mainCriteria.filter((c) => !fd.get(`c_${c.id}`))
  if (missing.length === 0) return null
  return {
    fieldErrors: Object.fromEntries(missing.map((c) => [`c_${c.id}`, [MISSING_STARS_FIELD_ERROR]])),
    message: missingStarsMessage(missing.map((c) => c.name)),
  }
}

function digestOf(error: unknown): string {
  if (typeof error !== 'object' || error === null || !('digest' in error)) return ''
  return typeof error.digest === 'string' ? error.digest : ''
}

/** redirect() in a server action rejects the call with this – a saved rating answers with it. */
export const isRedirectError = (error: unknown) => digestOf(error).startsWith('NEXT_REDIRECT')

/** The redirect to the next tree after a save – not the ones that refuse it (round over, no seat). */
export const isSavedRedirect = (error: unknown) => isRedirectError(error) && /[?&]saved=\d/.test(digestOf(error))

/** redirect(), notFound() …: how Next moves the page on, not a failure – always pass it on. */
export const isNextSignal = (error: unknown) => digestOf(error).startsWith('NEXT_')
