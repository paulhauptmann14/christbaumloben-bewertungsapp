'use client'

import { usePhotoLightbox } from '@/components/photo-lightbox'
import { TreePhoto } from '@/components/tree-photo'
import type { StripPhoto } from '@/lib/photo/gallery'

/**
 * A tree's title photo as a small square for list rows; a tap opens all of its photos in <PhotoLightbox>.
 * `thumbUrl`: the small version, without it the photo itself. Several photos show their number.
 */
export function PhotoThumb({
  photos,
  thumbUrl,
  treeName,
}: {
  photos: readonly StripPhoto[]
  thumbUrl?: string
  treeName: string
}) {
  const { openAt, lightbox } = usePhotoLightbox(photos, treeName)
  if (photos.length === 0) return null
  const several = photos.length > 1
  return (
    <>
      <button
        type="button"
        aria-label={several ? `${photos.length} Fotos von ${treeName} vergrößern` : `${treeName} vergrößern`}
        onClick={openAt(0)}
        className="relative shrink-0 cursor-zoom-in rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring"
      >
        <TreePhoto url={thumbUrl ?? photos[0].url} alt="" variant="thumb" className="size-16" />
        {several && (
          <span
            aria-hidden
            className="absolute right-1 bottom-1 grid size-5 place-items-center rounded-full bg-background/80 text-xs font-medium tabular-nums text-foreground backdrop-blur-sm"
          >
            {photos.length}
          </span>
        )}
      </button>
      {lightbox}
    </>
  )
}
