'use client'

import { useState, type ReactNode } from 'react'
import { Maximize2 } from 'lucide-react'
import { PhotoLightbox } from '@/components/photo-lightbox'
import { TreePhoto } from '@/components/tree-photo'
import { photoAlt, type StripPhoto } from '@/lib/photo/gallery'
import { cn } from '@/lib/utils'

/**
 * A tree's photos side by side, swiped horizontally with scroll snapping; the next photo peeks in so it is clear
 * there is more. Every photo keeps the fixed 4:3 box of <TreePhoto>; a tap opens it uncropped in <PhotoLightbox>.
 * The button lies over the photo instead of around it, so the photo stays an image for screen readers and the
 * delete button (`overlay`) isn't nested in it.
 * Several photos make it a scroll area that keyboards can reach, and that the tree swipe leaves alone.
 */
export function PhotoStrip<P extends StripPhoto>({
  photos,
  treeName,
  overlay,
  className,
}: {
  photos: readonly P[]
  treeName: string
  /** Drawn over a photo's top right corner, e.g. its delete button */
  overlay?: (photo: P, index: number) => ReactNode
  className?: string
}) {
  const [open, setOpen] = useState<{ at: number; tapped: boolean } | null>(null)
  if (photos.length === 0) return null
  const several = photos.length > 1

  function onClose() {
    // The browser hands focus back to where it was: right for keyboards, but after a tap Safari picks the
    // scroll area and frames it
    if (open?.tapped && document.activeElement instanceof HTMLElement) document.activeElement.blur()
    setOpen(null)
  }

  return (
    <>
      <div
        role={several ? 'region' : undefined}
        aria-label={several ? `Fotos von ${treeName}` : undefined}
        tabIndex={several ? 0 : undefined}
        data-swipe-ignore={several ? '' : undefined}
        className={cn(
          'overflow-x-auto overscroll-x-contain rounded-xl outline-none [scrollbar-width:thin] focus-visible:ring-3 focus-visible:ring-ring/50',
          several && 'snap-x snap-mandatory',
          className,
        )}
      >
        <ul className={cn('flex gap-2', several && 'pb-2')}>
          {photos.map((photo, i) => (
            <li key={photo.id} className={cn('relative shrink-0 snap-start', several ? 'w-[85%]' : 'w-full')}>
              <TreePhoto url={photo.url} alt={photoAlt(treeName, i)} variant="wide" />
              <button
                type="button"
                aria-label={`${photoAlt(treeName, i)} vergrößern`}
                // Pressed with a key, a click has no detail
                onClick={(e) => setOpen({ at: i, tapped: e.detail > 0 })}
                className="absolute inset-0 cursor-zoom-in rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset"
              >
                <span className="absolute right-2 bottom-2 grid size-7 place-items-center rounded-full bg-background/80 text-foreground backdrop-blur-sm">
                  <Maximize2 className="size-3.5" aria-hidden />
                </span>
              </button>
              {overlay && <div className="absolute top-1 right-1">{overlay(photo, i)}</div>}
            </li>
          ))}
        </ul>
      </div>
      {open && <PhotoLightbox photos={photos} treeName={treeName} start={open.at} onClose={onClose} />}
    </>
  )
}
