'use client'

import { useState, useTransition } from 'react'
import { House } from 'lucide-react'
import { textLink, textLinkFocus } from '@/components/styles'
import { useUnsavedGuard } from '@/components/unsaved-guard'
import type { ActionState } from '@/lib/action-state'
import { cn } from '@/lib/utils'

const FAILED = 'Das hat nicht geklappt. Versuch es gleich nochmal.'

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

  function handleClick() {
    // Stars that are set but not saved would be gone with the form
    if (pending || guard.shouldBlockTap()) return
    startTransition(async () => {
      let next: string | undefined
      try {
        next = (await action(!own))?.message
      } catch {
        next = FAILED
      }
      if (!next) guard.markClean()
      startTransition(() => setMessage(next))
    })
  }

  return (
    <div className={className}>
      <button
        type="button"
        onClick={handleClick}
        // Not `disabled`: that would drop the keyboard focus
        aria-disabled={pending}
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
