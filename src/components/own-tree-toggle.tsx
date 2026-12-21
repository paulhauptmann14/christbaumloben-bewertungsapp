'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import { House } from 'lucide-react'
import { textLink, textLinkFocus } from '@/components/styles'
import { useUnsavedGuard } from '@/components/unsaved-guard'
import type { ActionState } from '@/lib/action-state'
import { cn } from '@/lib/utils'

const FAILED = 'Das hat nicht geklappt. Versuch es gleich nochmal.'

/**
 * The button and its counterpart stand in different places, so a tap removes the focused one. The next one to
 * appear takes the focus over; otherwise keyboard and screen reader users would start at the top of the page.
 */
const handover = { pending: false }

/**
 * The small "Das ist mein Baum" under the tree's name, and the way back. Deliberately quiet: most guests
 * never need it. The page re-renders after the action (the rating form gives way to a short note).
 */
export function OwnTreeToggle({
  action,
  own,
  className,
}: {
  /** setOwnTreeAction, bound to round and tree */
  action: (own: boolean) => Promise<ActionState>
  own: boolean
  className?: string
}) {
  const guard = useUnsavedGuard()
  const [message, setMessage] = useState<string>()
  const [pending, startTransition] = useTransition()
  const button = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!handover.pending) return
    handover.pending = false
    button.current?.focus({ preventScroll: true })
  }, [])

  function handleClick() {
    // Stars that are set but not saved would be gone with the form
    if (pending || guard.shouldBlockTap()) return
    startTransition(async () => {
      let next: string | undefined
      handover.pending = true
      try {
        next = (await action(!own))?.message
      } catch {
        next = FAILED
      }
      if (!next) guard.markClean()
      // The counterpart appears with the answer, or not at all (old tab): never focus something much later
      setTimeout(() => (handover.pending = false), next ? 0 : 1000)
      startTransition(() => setMessage(next))
    })
  }

  return (
    <div className={className}>
      <button
        ref={button}
        type="button"
        onClick={handleClick}
        // Not `disabled`: that would drop the keyboard focus
        aria-disabled={pending}
        // Read out with the focus: what the tap has changed
        aria-describedby={own ? 'own-tree-heading' : undefined}
        className={cn(textLink, textLinkFocus, 'gap-1.5 text-sm font-normal text-muted-foreground hover:text-foreground aria-disabled:opacity-50')}
      >
        {!own && <House className="size-4" aria-hidden />}
        {own ? 'Doch nicht mein Baum' : 'Das ist mein Baum'}
      </button>
      {/* Always rendered, so screen readers announce the message when it appears */}
      <p aria-live="polite" className="text-sm text-destructive">
        {message}
      </p>
    </div>
  )
}
