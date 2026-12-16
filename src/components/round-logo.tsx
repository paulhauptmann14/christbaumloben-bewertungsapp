import { cn } from '@/lib/utils'

/**
 * The round's logo from a signed Storage URL. A plain <img> for the same reasons as <TreePhoto> (private,
 * short-lived URLs). Fixed box and `object-contain`: any proportion fits, nothing jumps when it arrives.
 * `alt` is "Logo von {Rundenname}" where no round name is visible next to it, otherwise "".
 * Renders nothing without a URL – a round without a logo looks exactly as before.
 */
export function RoundLogo({
  url,
  alt,
  size,
  className,
}: {
  url: string | null | undefined
  alt: string
  size: 'sm' | 'lg'
  className?: string
}) {
  if (!url) return null
  const large = size === 'lg'
  return (
    // eslint-disable-next-line @next/next/no-img-element -- signed private URLs, see <TreePhoto>
    <img
      src={url}
      alt={alt}
      width={large ? 256 : 112}
      height={large ? 128 : 56}
      decoding="async"
      className={cn(
        'shrink-0 object-contain object-left',
        large ? 'h-20 w-40 lg:h-32 lg:w-64' : 'h-14 w-28',
        className,
      )}
    />
  )
}

/** The logo's alt text where the round name is not shown next to it. */
export const logoAlt = (roundName: string) => `Logo von ${roundName}`
