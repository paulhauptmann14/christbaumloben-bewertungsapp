'use client'

import { useSyncExternalStore } from 'react'
import { parseQueue, pendingKey, removePending, serializeQueue, upsertPending, type PendingRating } from '@/lib/runde/pending-ratings'

// Same-tab changes; other tabs report theirs through the 'storage' event
const CHANGE_EVENT = 'cb-pending-ratings'
const EMPTY: PendingRating[] = []

export function storage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    // Blocked storage (some private modes) throws on access
    return null
  }
}

/** The round's queue, without expired entries (they are removed from storage too). */
export function loadPending(code: string): PendingRating[] {
  const store = storage()
  if (!store) return EMPTY
  const raw = store.getItem(pendingKey(code))
  const queue = parseQueue(raw, Date.now())
  if (raw !== null && (queue.length === 0 || serializeQueue(queue) !== raw)) writePending(code, queue)
  return queue
}

/** false: the phone wouldn't keep it (storage blocked or full). */
function writePending(code: string, queue: PendingRating[]): boolean {
  const store = storage()
  if (!store) return false
  try {
    if (queue.length === 0) store.removeItem(pendingKey(code))
    else store.setItem(pendingKey(code), serializeQueue(queue))
  } catch {
    return false
  }
  window.dispatchEvent(new Event(CHANGE_EVENT))
  return true
}

/** Keep a rating on the phone; a queued one of the same tree is replaced. */
export function keepPending(code: string, entry: PendingRating): boolean {
  return writePending(code, upsertPending(loadPending(code), entry))
}

/** Drop a tree's queued rating – with `savedAt`, only that very save. */
export function dropPending(code: string, treeId: string, savedAt?: number) {
  const queue = loadPending(code)
  const next = removePending(queue, treeId, savedAt)
  if (next !== queue) writePending(code, next)
}

// Trees whose save is on its way. An older kept copy must not follow it: it would win on the server.
const saving = new Map<string, number>()
const savingKey = (code: string, treeId: string) => `${code}:${treeId}`

/** Marks a save as on its way until `sent` settles. */
export function trackSave(code: string, treeId: string, sent: Promise<unknown>) {
  const key = savingKey(code, treeId)
  saving.set(key, (saving.get(key) ?? 0) + 1)
  const done = () => {
    const left = (saving.get(key) ?? 1) - 1
    if (left > 0) saving.set(key, left)
    else saving.delete(key)
  }
  sent.then(done, done)
}

export const isSaving = (code: string, treeId: string) => saving.has(savingKey(code, treeId))

export function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange)
    window.removeEventListener('storage', onChange)
  }
}

// useSyncExternalStore needs the same array for the same stored text
const snapshots = new Map<string, { raw: string | null; queue: PendingRating[] }>()

function snapshot(code: string): PendingRating[] {
  const raw = storage()?.getItem(pendingKey(code)) ?? null
  const cached = snapshots.get(code)
  if (cached && cached.raw === raw) return cached.queue
  const queue = raw === null ? EMPTY : parseQueue(raw, Date.now())
  snapshots.set(code, { raw, queue })
  return queue
}

/** The round's queued ratings, live; empty on the server and while hydrating. */
export function usePendingRatings(code: string | undefined): PendingRating[] {
  return useSyncExternalStore(
    subscribe,
    () => (code ? snapshot(code) : EMPTY),
    () => EMPTY,
  )
}
