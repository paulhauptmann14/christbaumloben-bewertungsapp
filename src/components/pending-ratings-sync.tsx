'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { resendRatingAction } from '@/app/runde/[code]/actions'
import { marginNote } from '@/components/styles'
import type { ResendResult } from '@/lib/action-state'
import { toFormData } from '@/lib/runde/pending-ratings'
import { cn } from '@/lib/utils'
import { rejectPending } from './rating-drafts'
import { dropPending, isSaving, loadPending, usePendingRatings } from './pending-ratings'

/** Next try while ratings wait and the browser reports no 'online' event (e.g. the server was unreachable) */
const RETRY_MS = 15_000
/** "gesendet" goes away again; refusals stay until the page changes */
const SENT_NOTE_MS = 8_000

type Note = { key: string; text: string; error: boolean }

/**
 * Sends ratings that were kept on the phone without network: on load, when the tab becomes visible,
 * on the browser's 'online' event and every few seconds while some wait. Shows nothing while the
 * queue is empty; the live region is always there so later messages are announced.
 */
export function PendingRatingsSync({
  code,
  exceptTreeId,
  noteClassName = 'mt-4',
}: {
  code: string
  /** The tree of the open form – the form shows its own "wartet auf Netz" */
  exceptTreeId?: string
  noteClassName?: string
}) {
  const router = useRouter()
  const queue = usePendingRatings(code)
  const [notes, setNotes] = useState<Note[]>([])
  const busy = useRef(false)

  const flush = useCallback(async () => {
    if (busy.current || navigator.onLine === false) return
    const items = loadPending(code)
    if (items.length === 0) return
    busy.current = true
    const done: Note[] = []
    let sent = false
    try {
      for (const item of items) {
        // A newer save of this tree is on its way; if it fails, it replaces this copy
        if (isSaving(code, item.treeId)) continue
        // Saved again or sent by another tab since the list was read: this copy is outdated
        if (!loadPending(code).some((p) => p.treeId === item.treeId && p.savedAt === item.savedAt)) continue
        let result: ResendResult
        try {
          result = await resendRatingAction(code, item.treeId, item.position, toFormData(item.fields))
        } catch {
          // No network after all, or the server is down: everything stays for the next try
          break
        }
        if (result.status === 'retry') continue
        // Only this very save: a newer one of the same tree may have come in meanwhile
        if (result.status === 'sent') dropPending(code, item.treeId, item.savedAt)
        else rejectPending(code, item)
        const key = `${item.treeId}:${item.savedAt}`
        if (result.status === 'sent') {
          sent = true
          done.push({ key, text: `Bewertung von Baum #${item.position} gesendet.`, error: false })
        } else {
          done.push({ key, text: `Baum #${item.position} konnte nicht gespeichert werden: ${result.message}`, error: true })
        }
      }
    } finally {
      busy.current = false
    }
    if (done.length > 0) setNotes((prev) => [...prev.filter((n) => !done.some((d) => d.key === n.key)), ...done])
    if (sent) router.refresh()
  }, [code, router])

  useEffect(() => {
    // Right after the page is there – a task later, as flush() sets state once it is done
    const first = setTimeout(() => void flush(), 0)
    const onOnline = () => void flush()
    const onVisible = () => {
      if (document.visibilityState === 'visible') void flush()
    }
    window.addEventListener('online', onOnline)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearTimeout(first)
      window.removeEventListener('online', onOnline)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [flush])

  const waiting = queue.length > 0
  useEffect(() => {
    if (!waiting) return
    const id = setInterval(() => void flush(), RETRY_MS)
    return () => clearInterval(id)
  }, [waiting, flush])

  const hasSent = notes.some((n) => !n.error)
  useEffect(() => {
    if (!hasSent) return
    const timer = setTimeout(() => setNotes((prev) => prev.filter((n) => n.error)), SENT_NOTE_MS)
    return () => clearTimeout(timer)
  }, [hasSent, notes])

  const others = queue.filter((p) => p.treeId !== exceptTreeId).sort((a, b) => a.position - b.position)

  return (
    <>
      {others.length > 0 && (
        <p className={cn(marginNote, noteClassName)}>
          Wartet auf Netz: {others.map((p) => `Baum #${p.position}`).join(', ')}
        </p>
      )}
      <div role="status" aria-live="polite">
        {notes.map((n) => (
          <p key={n.key} className={cn(marginNote, noteClassName, n.error && 'border-destructive text-destructive')}>
            {n.text}
          </p>
        ))}
      </div>
    </>
  )
}
