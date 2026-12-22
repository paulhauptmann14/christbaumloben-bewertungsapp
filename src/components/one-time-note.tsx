'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { useSearchParams } from 'next/navigation'
import { marginNote } from '@/components/styles'
import { cn } from '@/lib/utils'

/**
 * Confirms once what an action did before its redirect ('/?deleted=1'). The parameter is removed from the
 * address right away, so a reload or a shared link doesn't show it again.
 * Uses useSearchParams – render it inside <Suspense> on static pages.
 */
export function OneTimeNote({ param, className, children }: { param: string; className?: string; children: ReactNode }) {
  const params = useSearchParams()
  // Read once: removing the parameter below must not hide the note again
  const [show] = useState(() => params.get(param) === '1')

  useEffect(() => {
    if (!show) return
    const url = new URL(window.location.href)
    url.searchParams.delete(param)
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
  }, [show, param])

  if (!show) return null
  return (
    <p role="status" className={cn(marginNote, className)}>
      {children}
    </p>
  )
}
