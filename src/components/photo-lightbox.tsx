'use client'

import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { iconButtonClass } from '@/components/ui/button'
import { photoAlt, type StripPhoto } from '@/lib/photo/gallery'
import { cn } from '@/lib/utils'

// White on black in both themes: a photo is judged best without a coloured surround
const controlClass = cn(
  iconButtonClass,
  'rounded-full text-white hover:bg-white/15 hover:text-white focus-visible:ring-white/70 dark:hover:bg-white/15',
)

/** Opening and closing <PhotoLightbox>: `openAt(i)` handles the click on photo i, `lightbox` is rendered beside it. */
export function usePhotoLightbox(photos: readonly StripPhoto[], treeName: string) {
  const [open, setOpen] = useState<{ at: number; tapped: boolean } | null>(null)

  function onClose() {
    // The browser hands focus back to where it was: right for keyboards, but after a tap Safari picks the
    // scroll area and frames it
    if (open?.tapped && document.activeElement instanceof HTMLElement) document.activeElement.blur()
    setOpen(null)
  }

  return {
    // Pressed with a key, a click has no detail
    openAt: (at: number) => (e: MouseEvent) => setOpen({ at, tapped: e.detail > 0 }),
    lightbox: open && <PhotoLightbox photos={photos} treeName={treeName} start={open.at} onClose={onClose} />,
  }
}

/**
 * A tree's photos uncropped on the whole screen, starting at the tapped one. A native <dialog>: it brings the focus
 * trap, Escape, Android's back gesture and the top layer (above <TreeSwipe>'s transform) without any extra code.
 * Swiping is plain scroll snapping, pinching the browser's own zoom. Mounted only while open; `onClose` unmounts it.
 */
export function PhotoLightbox({
  photos,
  treeName,
  start,
  onClose,
}: {
  photos: readonly StripPhoto[]
  treeName: string
  start: number
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const scroller = useRef<HTMLUListElement>(null)
  const [index, setIndex] = useState(start)
  const several = photos.length > 1
  // A photo may be deleted by someone else while this is open
  const current = Math.min(index, photos.length - 1)

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
    // Not the close button: Safari would draw its focus ring right after a tap
    dialog.current?.focus()
    const el = scroller.current
    el?.scrollTo({ left: start * el.clientWidth, behavior: 'instant' })
  }, [start])

  const close = () => dialog.current?.close()

  function go(to: number) {
    const el = scroller.current
    if (el && to >= 0 && to < photos.length) el.scrollTo({ left: to * el.clientWidth })
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    go(current + (e.key === 'ArrowRight' ? 1 : -1))
  }

  return (
    <dialog
      ref={dialog}
      tabIndex={-1}
      aria-label={several ? `Fotos von ${treeName}` : `Foto von ${treeName}`}
      data-swipe-ignore=""
      onClose={onClose}
      onKeyDown={onKeyDown}
      className="photo-lightbox fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none flex-col bg-black text-white outline-none open:flex open:animate-in open:fade-in-0 open:duration-200 motion-reduce:animate-none"
    >
      <div className="flex shrink-0 items-center gap-3 pt-[max(0.25rem,env(safe-area-inset-top))] pr-[max(0.25rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))]">
        <p className="min-w-0 flex-1 truncate font-display text-lg">{treeName}</p>
        {several && (
          <p aria-live="polite" className="shrink-0 text-sm tabular-nums">
            {current + 1} von {photos.length}
          </p>
        )}
        <button type="button" aria-label="Schließen" onClick={close} className={controlClass}>
          <X className="size-6" aria-hidden />
        </button>
      </div>
      <div className="relative min-h-0 flex-1 pb-[env(safe-area-inset-bottom)]">
        <ul
          ref={scroller}
          onScroll={(e) => {
            const { scrollLeft, clientWidth } = e.currentTarget
            if (clientWidth > 0) setIndex(Math.round(scrollLeft / clientWidth))
          }}
          className="flex h-full snap-x snap-mandatory overflow-x-auto overscroll-contain scroll-smooth [scrollbar-width:none] motion-reduce:scroll-auto"
        >
          {photos.map((photo, i) => (
            <li
              key={photo.id}
              onClick={(e) => {
                if (e.target === e.currentTarget) close()
              }}
              className="flex h-full w-full shrink-0 snap-center items-center justify-center"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- signed private URLs, see <TreePhoto> */}
              <img src={photo.url} alt={photoAlt(treeName, i)} decoding="async" className="max-h-full max-w-full object-contain" />
            </li>
          ))}
        </ul>
        {/* Fingers swipe; a mouse needs something to click (`any-pointer` would also match iPhones) */}
        {several && (
          <div className="pointer-events-none absolute inset-x-2 top-1/2 hidden -translate-y-1/2 justify-between pointer-fine:flex">
            <button
              type="button"
              aria-label="Vorheriges Foto"
              disabled={current === 0}
              onClick={() => go(current - 1)}
              className={cn(controlClass, 'pointer-events-auto bg-black/50')}
            >
              <ChevronLeft className="size-6" aria-hidden />
            </button>
            <button
              type="button"
              aria-label="Nächstes Foto"
              disabled={current === photos.length - 1}
              onClick={() => go(current + 1)}
              className={cn(controlClass, 'pointer-events-auto bg-black/50')}
            >
              <ChevronRight className="size-6" aria-hidden />
            </button>
          </div>
        )}
      </div>
    </dialog>
  )
}
