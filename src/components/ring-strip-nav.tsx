'use client'

import { useEffect, useRef, type ReactNode } from 'react'

/** The scrolling row of rings; starts with the open tree in the middle instead of always at tree 1. */
export function RingStripNav({ currentPosition, children }: { currentPosition?: number; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const nav = ref.current
    const current = nav?.querySelector('[aria-current=page]')
    if (!nav || !current) return
    const row = nav.getBoundingClientRect()
    const ring = current.getBoundingClientRect()
    // Only sideways: scrollIntoView would move the page, too
    nav.scrollLeft += ring.left + ring.width / 2 - (row.left + row.width / 2)
  }, [currentPosition])
  return (
    <nav
      ref={ref}
      aria-label="Bäume"
      className="-mx-4 flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden px-4 py-1 lg:hidden"
    >
      {children}
    </nav>
  )
}
