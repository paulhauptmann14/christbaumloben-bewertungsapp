'use client'

import { useSyncExternalStore } from 'react'
import { DRAFTS_KEY, parseDrafts, removeDraft, sameFields, upsertDraft, type RatingDraft, type RatingFields } from '@/lib/runde/rating-drafts'
import { storage } from './pending-ratings'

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
