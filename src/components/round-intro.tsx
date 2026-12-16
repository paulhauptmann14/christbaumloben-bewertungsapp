import type { ReactNode } from 'react'
import { RoundDescription } from '@/components/round-description'
import { RoundLogo } from '@/components/round-logo'
import { CornerTree } from '@/components/tree-mark'
import { cn } from '@/lib/utils'

/**
 * Large title in front of the corner tree, with an optional small line above it – the start of every
 * pre-round view (invitation, waiting, rejoin) and of the "not found" page.
 */
export function RoundIntro({
  title,
  kicker,
  description = null,
  logoUrl = null,
  sentence = false,
  children,
}: {
  title: ReactNode
  kicker?: ReactNode
  /** The host's note under the round name */
  description?: string | null
  /** The round's logo (signed URL), small above the greeting; none: nothing changes */
  logoUrl?: string | null
  /** A whole sentence instead of a name: stays a size smaller on laptops */
  sentence?: boolean
  children?: ReactNode
}) {
  return (
    <div className="relative">
      <CornerTree />
      {/* The round name is the title right below, so the logo is decoration (alt "") */}
      {logoUrl && (
        <div className="relative pt-28 lg:pt-16">
          <RoundLogo url={logoUrl} alt="" size="sm" />
        </div>
      )}
      {kicker !== undefined && <p className={cn('relative text-sm text-muted-foreground', !logoUrl && 'pt-28 lg:pt-16', logoUrl && 'mt-4')}>{kicker}</p>}
      <h1
        className={cn(
          'relative font-display text-4xl leading-[1.08] font-medium tracking-tight md:text-5xl',
          kicker !== undefined ? 'mt-1' : logoUrl ? 'mt-4' : 'pt-28 lg:pt-16',
          !sentence && 'lg:text-6xl lg:leading-[1.02]',
        )}
      >
        {title}
      </h1>
      <RoundDescription text={description} className="relative mt-3" />
      {children}
    </div>
  )
}

/** Muted hint under the intro title */
export function IntroNote({ className, children }: { className?: string; children: ReactNode }) {
  return <p className={cn('relative mt-4 max-w-[34ch] text-muted-foreground', className)}>{children}</p>
}
