'use client'

import type { ActionState, FormAction } from '@/lib/action-state'
import { checkMainStars, isNetworkError, isRedirectError, ratingFields } from '@/lib/runde/pending-ratings'
import { dropPending, keepPending } from './pending-ratings'

/** Where a kept rating belongs: the round and the bound arguments of the save. */
export type OfflineTarget = { code: string; treeId: string; position: number }

export const KEPT_MESSAGE = 'Gespeichert auf deinem Handy – wird gesendet, sobald du wieder Netz hast.'
const NOT_KEPT = 'Kein Netz, und dein Handy konnte die Bewertung nicht speichern. Versuch es gleich nochmal.'

/**
 * The save of the rating form, with a buffer for the cellar: without network (browser offline, or
 * the request never reached the server) the rating is kept on the phone and sent later by
 * <PendingRatingsSync> through the same checks. Everything else goes to the action as before.
 */
export function withOfflineBuffer(
  action: FormAction,
  target: OfflineTarget,
  mainCriteria: { id: string; name: string }[],
  onKept?: () => void,
): FormAction {
  const keep = (fd: FormData): ActionState => {
    // Nothing should wait for hours only to be refused as incomplete
    const missing = checkMainStars(fd, mainCriteria)
    if (missing) return missing
    const kept = keepPending(target.code, {
      treeId: target.treeId,
      position: target.position,
      fields: ratingFields(fd),
      savedAt: Date.now(),
    })
    if (!kept) return { message: NOT_KEPT }
    onKept?.()
    return { ok: true }
  }

  return async (prev, fd) => {
    if (navigator.onLine === false) return keep(fd)
    try {
      return await action(prev, fd)
    } catch (error) {
      if (isNetworkError(error)) return keep(fd)
      // Saved (the action moves on with a redirect): an older kept rating of this tree is outdated
      if (isRedirectError(error)) dropPending(target.code, target.treeId)
      throw error
    }
  }
}
