'use client'

import { useState } from 'react'
import { flushSync } from 'react-dom'
import { retintBrowserBars } from '@/components/browser-bars'
import { PALETTE_COOKIE, type Palette } from '@/lib/theme'
import { cn } from '@/lib/utils'

/**
 * Switches this device between red-white (HB-Club red) and fir green-white. The button shows a dot in the
 * color it switches to; the choice lives in a cookie, so the server renders the right colors right away.
 */
export function PaletteToggle({ initial }: { initial: Palette }) {
  const [current, setCurrent] = useState<Palette>(initial)
  const next: Palette = current === 'red' ? 'green' : 'red'

  function apply() {
    document.documentElement.dataset.palette = next
    retintBrowserBars()
    document.cookie = `${PALETTE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`
    // Synchronous, so the dot is part of the cross-fade's "after" snapshot
    flushSync(() => setCurrent(next))
  }

  function toggle() {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!document.startViewTransition || reduced) apply()
    else document.startViewTransition(apply).ready.catch(() => {})
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={next === 'green' ? 'Grün-weißes Design' : 'Rot-weißes Design'}
      className="grid size-12 place-items-center rounded-full outline-none transition-[background-color,transform] duration-100 active:scale-90 hover:bg-card focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span
        aria-hidden
        className={cn(
          'size-5 rounded-full ring-2 ring-card ring-offset-0 shadow-[0_0_0_3px_var(--border)]',
          next === 'green' ? 'bg-palette-green' : 'bg-palette-red',
        )}
      />
    </button>
  )
}
