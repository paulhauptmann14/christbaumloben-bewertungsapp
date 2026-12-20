import type { ReactNode } from 'react'
import { TreePhoto } from '@/components/tree-photo'
import { cn } from '@/lib/utils'

export type StripPhoto = { id: string; url: string }

/** "Nordmann am Brunnen" for the title photo, "Nordmann am Brunnen, Foto 2" for the others. */
export const photoAlt = (treeName: string, index: number) => (index === 0 ? treeName : `${treeName}, Foto ${index + 1}`)

/**
 * A tree's photos side by side, swiped horizontally with scroll snapping; the next photo peeks in so it is clear
 * there is more. Every photo keeps the fixed 4:3 box of <TreePhoto>. No hooks and no 'use client': the results
 * page renders it on the server, the gallery with its delete buttons (`overlay`) on the client.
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
  if (photos.length === 0) return null
  const several = photos.length > 1
  return (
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
            {overlay && <div className="absolute top-1 right-1">{overlay(photo, i)}</div>}
          </li>
        ))}
      </ul>
    </div>
  )
}
