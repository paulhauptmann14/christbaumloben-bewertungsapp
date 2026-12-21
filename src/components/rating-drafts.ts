'use client'

import { useSyncExternalStore } from 'react'
import type { PendingRating } from '@/lib/runde/pending-ratings'
import {
  DRAFTS_KEY,
  parseDrafts,
  refusedDraft,
  removeDraft,
  sameFields,
  toFields,
  upsertDraft,
  type RatingDraft,
  type RatingFields,
} from '@/lib/runde/rating-drafts'
import { dropPending, storage, subscribe } from './pending-ratings'

function write(drafts: RatingDraft[]) {
  try {
    if (drafts.length === 0) storage()?.removeItem(DRAFTS_KEY)
    else storage()?.setItem(DRAFTS_KEY, JSON.stringify(drafts))
  } catch {
    // Storage full or blocked: then there is just no draft
  }
}

const parse = (raw: string | null) => parseDrafts(raw, Date.now())
const load = () => parse(storage()?.getItem(DRAFTS_KEY) ?? null)

export function keepDraft(treeId: string, fields: RatingFields, base: RatingFields) {
  write(upsertDraft(load(), { treeId, fields, base, savedAt: Date.now() }))
}

/** With `sent`: only if the draft holds just that – anything typed while the save was on its way stays. */
export function dropDraft(treeId: string, sent?: RatingFields) {
  const drafts = load()
  const draft = drafts.find((d) => d.treeId === treeId)
  if (draft && sent && !sameFields(draft.fields, sent)) return
  write(removeDraft(drafts, treeId))
}

// Saves the server refused, so the open form knows they are not saved after all
const refused = new Set<string>()
const refusedKey = (treeId: string, savedAt: number) => `${treeId}:${savedAt}`

/** The server refused a waiting rating: out of the queue, but the stars stay as a draft. */
export function rejectPending(code: string, item: PendingRating) {
  const key = item.draftKey ?? item.treeId
  const drafts = load()
  const edited = drafts.find((d) => d.treeId === key)
  write(upsertDraft(drafts, refusedDraft(key, toFields(item.fields), edited, Date.now())))
  refused.add(refusedKey(item.treeId, item.savedAt))
  dropPending(code, item.treeId, item.savedAt)
}

export function useRefused(treeId: string | undefined, savedAt: number | undefined): boolean {
  return useSyncExternalStore(
    subscribe,
    () => treeId !== undefined && savedAt !== undefined && refused.has(refusedKey(treeId, savedAt)),
    () => false,
  )
}

const never = () => () => {}

/** The tree's draft, null without one – undefined on the server and while hydrating, when nobody knows yet. */
export function useStoredDraft(treeId: string | undefined): RatingDraft | null | undefined {
  const raw = useSyncExternalStore(
    never,
    () => storage()?.getItem(DRAFTS_KEY) ?? null,
    () => undefined,
  )
  if (raw === undefined) return undefined
  return parse(raw).find((d) => d.treeId === treeId) ?? null
}
