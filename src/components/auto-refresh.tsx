'use client'

import { useCallback, useEffect, useRef, useTransition } from 'react'
import { useRouter } from 'next/navigation'

/** How long the server may take to answer the small check before a refresh */
const CHECK_TIMEOUT_MS = 4000
/** A refresh that takes longer than this no longer holds the next one back */
const STUCK_MS = 30_000
/** RefreshOnReturn: signed photo links stay good for at least 10 minutes */
const STALE_MS = 9 * 60_000

/** Is the server there? A tiny static file, so the check costs next to nothing. */
async function reachable(): Promise<boolean> {
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), CHECK_TIMEOUT_MS)
  try {
    return (await fetch('/icon.svg', { method: 'HEAD', cache: 'no-store', signal: abort.signal })).ok
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
}

/**
 * router.refresh() that never costs the guest the page: when a refresh can't reach the server, Next reloads the
 * whole page, and without network that is the browser's error page. So ask first, and never refresh twice at once.
 * Answers whether a refresh was started.
 */
function useSafeRefresh(): () => Promise<boolean> {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const checking = useRef(false)
  const runningSince = useRef<number | null>(null)
  const mounted = useRef(false)

  useEffect(() => {
    if (!pending) runningSince.current = null
  }, [pending])
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  return useCallback(async () => {
    const running = runningSince.current !== null && Date.now() - runningSince.current < STUCK_MS
    if (checking.current || running || navigator.onLine === false) return false
    checking.current = true
    const ok = await reachable()
    checking.current = false
    if (!ok || !mounted.current) return false
    runningSince.current = Date.now()
    startTransition(() => {
      router.refresh()
    })
    return true
  }, [router])
}

const isVisible = () => document.visibilityState === 'visible'

/** Reloads server data while the tab is visible (live results), and at once when it becomes visible again. */
export function AutoRefresh({ intervalMs = 5000 }: { intervalMs?: number }) {
  const refresh = useSafeRefresh()
  useEffect(() => {
    const tick = () => {
      if (isVisible()) void refresh()
    }
    const id = setInterval(tick, intervalMs)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [refresh, intervalMs])
  return null
}

/** For the guests' finished results: hardly anything changes, but photo links expire while the phone is in the pocket. */
export function RefreshOnReturn() {
  const refresh = useSafeRefresh()
  useEffect(() => {
    let last = Date.now()
    const onReturn = () => {
      if (!isVisible() || Date.now() - last < STALE_MS) return
      void refresh().then((started) => {
        if (started) last = Date.now()
      })
    }
    document.addEventListener('visibilitychange', onReturn)
    // A phone often wakes up before its network does
    window.addEventListener('online', onReturn)
    return () => {
      document.removeEventListener('visibilitychange', onReturn)
      window.removeEventListener('online', onReturn)
    }
  }, [refresh])
  return null
}
