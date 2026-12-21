/**
 * What a guest entered at a tree without saving it yet, kept on the phone so a reload or a wrong tap doesn't
 * cost the stars. Never sent by itself – unlike a pending rating, which the guest did save.
 * Pure logic: reading and writing localStorage is the caller's job.
 */
export type RatingFields = Record<string, string>

export type RatingDraft = {
  /** The tree, with the guest in front (draftKey) – phones get passed around */
  treeId: string
  /** Everything in the form … */
  fields: RatingFields
  /** … and what it held before the guest changed anything */
  base: RatingFields
  savedAt: number
}

/** After this a draft is no longer offered, like a rating waiting for network. */
export const DRAFT_MAX_AGE_MS = 24 * 60 * 60 * 1000

/** One list for all rounds (localStorage key): tree IDs are unique, and every access clears out old drafts. */
export const DRAFTS_KEY = 'cb_rating_drafts'

export const draftKey = (treeId: string, guest?: string) => (guest ? `${guest}:${treeId}` : treeId)

export const toFields = (pairs: [string, string][]): RatingFields => Object.fromEntries(pairs)

const isFields = (value: unknown): value is RatingFields =>
  typeof value === 'object' && value !== null && !Array.isArray(value) && Object.values(value).every((v) => typeof v === 'string')

function isDraft(value: unknown): value is RatingDraft {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Record<string, unknown>
  return typeof v.treeId === 'string' && Number.isFinite(v.savedAt) && isFields(v.fields) && isFields(v.base)
}

/** The stored drafts without broken, foreign or expired ones. */
export function parseDrafts(raw: string | null, now: number): RatingDraft[] {
  if (!raw) return []
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return []
  }
  return Array.isArray(data) ? data.filter(isDraft).filter((d) => now - d.savedAt <= DRAFT_MAX_AGE_MS) : []
}

export const removeDraft = (drafts: RatingDraft[], treeId: string) => drafts.filter((d) => d.treeId !== treeId)

export const upsertDraft = (drafts: RatingDraft[], draft: RatingDraft) => [...removeDraft(drafts, draft.treeId), draft]

// The save trims texts and stores plain line breaks
const plain = (value: string | undefined) => (value ?? '').replace(/\r\n/g, '\n').trim()

export function sameFields(a: RatingFields, b: RatingFields): boolean {
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((name) => plain(a[name]) === plain(b[name]))
}

/**
 * The draft on top of the form's current start. Only what the guest changed: the drink count, for example,
 * may have gone on at other trees meanwhile.
 */
export function applyDraft(start: RatingFields, draft: RatingDraft): RatingFields {
  const changed = Object.entries(draft.fields).filter(([name, value]) => plain(value) !== plain(draft.base[name]))
  return { ...start, ...Object.fromEntries(changed) }
}

/** A rating the server refused becomes a draft again, with what was changed while it waited on top. */
export function refusedDraft(treeId: string, fields: RatingFields, edited: RatingDraft | undefined, now: number): RatingDraft {
  return { treeId, fields: edited ? applyDraft(fields, edited) : fields, base: {}, savedAt: now }
}
