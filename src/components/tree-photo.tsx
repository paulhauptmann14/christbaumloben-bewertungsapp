import { cn } from '@/lib/utils'

/**
 * A tree's photo from a signed Storage URL. A plain <img> on purpose: next/image would need the Supabase host
 * in next.config and would fetch and cache private, short-lived URLs on the server. The photo was already
 * downscaled in the browser (long edge 1600 px), so lazy loading plus fixed boxes is enough:
 * `width`/`height` and the aspect ratio reserve the space, nothing jumps when it arrives.
 * `alt` is the tree name; next to a visible name (list rows) pass `alt=""` so it isn't read twice.
 */
export function TreePhoto({
  url,
  alt,
  variant,
  className,
}: {
  url: string | null | undefined
  alt: string
  variant: 'thumb' | 'wide'
  className?: string
}) {
  if (!url) return null
  const thumb = variant === 'thumb'
  return (
    // eslint-disable-next-line @next/next/no-img-element -- signed private URLs, see above
    <img
      src={url}
      alt={alt}
      width={thumb ? 96 : 800}
      height={thumb ? 96 : 600}
      loading="lazy"
      decoding="async"
      className={cn(
        'shrink-0 bg-secondary object-cover',
        thumb ? 'size-12 rounded-lg' : 'aspect-[4/3] w-full rounded-xl',
        className,
      )}
    />
  )
}
