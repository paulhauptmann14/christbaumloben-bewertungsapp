'use client'

import type { ActionState, FormAction } from '@/lib/action-state'
import { checkMainStars, isNextSignal, isRedirectError, isSavedRedirect, ratingFields } from '@/lib/runde/pending-ratings'
import { draftKey } from '@/lib/runde/rating-drafts'
import { dropPending, keepPending, trackSave } from './pending-ratings'

/** Where a kept rating belongs: the round and the bound arguments of the save. */
export type OfflineTarget = {
  code: string
  treeId: string
  position: number
  /** The guest's ID: drafts on a shared phone belong to one guest */
  guest?: string
}

export const KEPT_MESSAGE = 'Gespeichert auf deinem Handy – wird gesendet, sobald du wieder Netz hast.'
/** After this the save stops waiting for a stalled connection and the rating stays on the phone */
export const SAVE_TIMEOUT_MS = 12_000
const NOT_KEPT = 'Kein Netz, und dein Handy konnte die Bewertung nicht speichern. Versuch es gleich nochmal.'

/**
 * The save of the rating form, with a buffer for the cellar: when it doesn't get through (browser offline,
 * request failed, no answer in time, a gateway error) the rating is kept on the phone and sent later by
 * <PendingRatingsSync> through the same checks. Answers of the action itself go through as before.
 */
export function withOfflineBuffer(
  action: FormAction,
  target: OfflineTarget,
  mainCriteria: { id: string; name: string }[],
  /** Gets the fields that were kept – the guest may have typed on meanwhile */
  onKept?: (kept: FormData, savedAt: number) => void,
): FormAction {
  const keep = (fd: FormData, savedAt = Date.now()): ActionState => {
    // Nothing should wait for hours only to be refused as incomplete
    const missing = checkMainStars(fd, mainCriteria)
    if (missing) return missing
    const kept = keepPending(target.code, {
      treeId: target.treeId,
      position: target.position,
      fields: ratingFields(fd),
      savedAt,
      draftKey: draftKey(target.treeId, target.guest),
    })
    if (!kept) return { message: NOT_KEPT }
    onKept?.(fd, savedAt)
    return { ok: true }
  }

  return async (prev, fd) => {
    if (navigator.onLine === false) return keep(fd)
    const sent = action(prev, fd)
    trackSave(target.code, target.treeId, sent)
    let timer: ReturnType<typeof setTimeout> | undefined
    const timeout = new Promise<'timeout'>((resolve) => {
      timer = setTimeout(() => resolve('timeout'), SAVE_TIMEOUT_MS)
    })
    try {
      const answer = await Promise.race([sent, timeout])
      if (answer !== 'timeout') return answer
      const savedAt = Date.now()
      // It may still arrive: then this very copy needn't be sent again. A refusal is left to the later sending,
      // which tells the guest
      sent.catch((error) => {
        if (isSavedRedirect(error)) dropPending(target.code, target.treeId, savedAt)
      })
      return keep(fd, savedAt)
    } catch (error) {
      // Saved (the action moves on with a redirect): an older kept rating of this tree is outdated
      if (isRedirectError(error)) dropPending(target.code, target.treeId)
      if (isNextSignal(error)) throw error
      return keep(fd)
    } finally {
      clearTimeout(timer)
    }
  }
}
