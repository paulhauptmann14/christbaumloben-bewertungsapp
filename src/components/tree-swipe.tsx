'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { UNSAVED_HINT, useUnsavedGuard } from '@/components/unsaved-guard'
import { decideSwipe, rubberband, springStep } from '@/lib/gesture'
import { cn } from '@/lib/utils'

const SLOP = 10 // px of movement before a direction is decided
const EDGE = 24 // px – left/right screen edges belong to the system back/forward gesture
/** The next tree is usually there before anyone could read a note */
const LOADING_NOTE_MS = 400
const LOADING = 'Der nächste Baum lädt …'
const NO_NETWORK = 'Gerade kein Netz. Versuch es gleich nochmal.'
const VELOCITY_WINDOW = 100 // ms of pointer history used for the release velocity

type Sample = { t: number; x: number }

/**
 * Swipe between trees on touch screens. The content follows the finger 1:1, the release velocity
 * decides (projected endpoint) and hands over to a spring – so it can be grabbed again mid-flight.
 * Only the content moves (CSS var --swipe-x, see globals.css); the fixed bottom bar stays put.
 * Unsaved stars block the swipe, so nothing gets lost – the state lives in <UnsavedGuardProvider>,
 * shared with the ring strip and the links.
 */
export function TreeSwipe({
  prevHref,
  nextHref,
  className,
  children,
}: {
  prevHref?: string
  nextHref?: string
  className?: string
  children: ReactNode
}) {
  const router = useRouter()
  const root = useRef<HTMLDivElement>(null)
  const x = useRef(0)
  const frame = useRef(0)
  const guard = useUnsavedGuard()
  const [note, setNote] = useState<string | null>(null)
  const noteTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const gesture = useRef<{ id: number; startX: number; startY: number; from: number; active: boolean; samples: Sample[] } | null>(null)

  useEffect(() => {
    if (prevHref) router.prefetch(prevHref)
    if (nextHref) router.prefetch(nextHref)
  }, [router, prevHref, nextHref])

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current)
      clearTimeout(noteTimer.current)
    },
    [],
  )

  const width = () => root.current?.offsetWidth ?? window.innerWidth

  function apply(value: number) {
    x.current = value
    const el = root.current
    if (!el) return
    el.style.setProperty('--swipe-x', `${value}px`)
    el.style.setProperty('--swipe-o', String(1 - Math.min(1, Math.abs(value) / el.offsetWidth) * 0.6))
  }

  function animateTo(target: number, velocity: number, onDone?: () => void) {
    cancelAnimationFrame(frame.current)
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) {
      apply(target)
      onDone?.()
      return
    }
    let state = { x: x.current, v: velocity }
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 1 / 30)
      last = now
      state = springStep(state, target, dt, { response: 0.3 })
      if (Math.abs(state.x - target) < 0.5 && Math.abs(state.v) < 20) {
        apply(target)
        onDone?.()
        return
      }
      apply(state.x)
      frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
  }

  function onPointerDown(e: React.PointerEvent) {
    if (e.pointerType === 'mouse' || !e.isPrimary) return
    // Fields, and horizontal scroll areas of their own (a tree's photos) keep their gestures
    if ((e.target as Element).closest('textarea, input, select, [data-swipe-ignore]')) return
    if (e.clientX < EDGE || e.clientX > window.innerWidth - EDGE) return
    clearTimeout(noteTimer.current)
    setNote(null)
    // Grab from wherever the content currently is – a running spring stops right there
    cancelAnimationFrame(frame.current)
    gesture.current = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      from: x.current,
      active: false,
      samples: [{ t: e.timeStamp, x: e.clientX }],
    }
  }

  function onPointerMove(e: React.PointerEvent) {
    const g = gesture.current
    if (!g || e.pointerId !== g.id) return
    const dx = e.clientX - g.startX
    const dy = e.clientY - g.startY
    if (!g.active) {
      if (Math.abs(dy) > SLOP && Math.abs(dy) >= Math.abs(dx)) {
        gesture.current = null // vertical: leave it to scrolling
        return
      }
      if (Math.abs(dx) <= SLOP) return
      g.active = true
      try {
        root.current?.setPointerCapture(e.pointerId)
      } catch {
        // pointer already gone – tracking still works while it lasts
      }
    }
    g.samples.push({ t: e.timeStamp, x: e.clientX })
    g.samples = g.samples.filter((s) => e.timeStamp - s.t <= VELOCITY_WINDOW)

    const raw = g.from + dx - Math.sign(dx) * SLOP
    const blocked = guard.isDirty() || (raw > 0 && !prevHref) || (raw < 0 && !nextHref)
    apply(blocked ? rubberband(raw, width()) : raw)
  }

  function onPointerEnd(e: React.PointerEvent) {
    const g = gesture.current
    if (!g || e.pointerId !== g.id) return
    gesture.current = null
    if (!g.active) return

    // The drag must not also count as a tap on a star (a click would follow right after pointerup)
    const swallow = (ev: Event) => {
      ev.stopPropagation()
      ev.preventDefault()
    }
    window.addEventListener('click', swallow, { capture: true, once: true })
    setTimeout(() => window.removeEventListener('click', swallow, true), 0)

    const first = g.samples[0]
    const lastSample = g.samples[g.samples.length - 1]
    const span = lastSample.t - first.t
    const velocity = span > 0 ? ((lastSample.x - first.x) / span) * 1000 : 0

    if (guard.isDirty()) {
      if (Math.abs(x.current) > SLOP) guard.warn()
      animateTo(0, velocity)
      return
    }
    const w = width()
    const decision = decideSwipe({ offset: x.current, velocity, width: w, hasPrev: !!prevHref, hasNext: !!nextHref })
    if (!decision) {
      animateTo(0, velocity)
      return
    }
    if (navigator.onLine === false) {
      setNote(NO_NETWORK)
      animateTo(0, velocity)
      return
    }
    const href = decision === 'next' ? nextHref! : prevHref!
    router.push(href)
    animateTo(decision === 'next' ? -w : w, velocity)
    // The content has left the screen: say why it stays empty on a slow connection
    noteTimer.current = setTimeout(() => setNote(LOADING), LOADING_NOTE_MS)
  }

  const hint = guard.hint ? UNSAVED_HINT : note

  return (
    <div
      ref={root}
      className={cn('tree-swipe relative touch-pan-y', className)}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      // Any star or note marks the form as unsaved
      onClickCapture={(e) => {
        if ((e.target as Element).closest('[role="radio"]')) guard.markDirty()
      }}
      onInput={guard.markDirty}
    >
      {/* Floats above the tree instead of pushing the content down while it shows */}
      <p
        aria-live="polite"
        className={
          hint
            ? 'material-sheet pointer-events-none absolute inset-x-0 top-2 z-10 rounded-xl border-l-2 border-fir px-4 py-3 text-sm animate-in fade-in-0 duration-200'
            : 'sr-only'
        }
      >
        {hint}
      </p>
      {children}
    </div>
  )
}
