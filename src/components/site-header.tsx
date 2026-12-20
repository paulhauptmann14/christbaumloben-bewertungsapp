'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { TreeMark } from '@/components/tree-mark'
import { PaletteToggle } from '@/components/palette-toggle'
import { ThemeToggle } from '@/components/theme-toggle'
import { SITE_FRAME_CLASSES, siteFrame } from '@/lib/site-frame'
import type { Palette, Theme } from '@/lib/theme'
import { cn } from '@/lib/utils'

/**
 * Slim bar on every page: the tree mark leads home from anywhere (admin area, guest pages, results),
 * the palette and theme switches stay on the right. Same width and gutter as the page below (see site-frame).
 */
export function SiteHeader({ theme, palette }: { theme: Theme | undefined; palette: Palette }) {
  const pathname = usePathname()
  return (
    <header className={cn('mx-auto w-full pt-2 print:hidden', SITE_FRAME_CLASSES[siteFrame(pathname)])}>
      {/* Negative margin: tap areas reach into the gutter, the mark stays on the content edge */}
      <div className="-mx-2 flex items-center justify-between">
        <Link
          href="/"
          aria-current={pathname === '/' ? 'page' : undefined}
          aria-label="Christbaumloben – zur Startseite"
          className="flex size-12 items-center rounded-md px-2 text-fir outline-none transition-opacity duration-100 hover:opacity-70 focus-visible:ring-2 focus-visible:ring-ring active:opacity-50"
        >
          <TreeMark className="size-8" />
        </Link>
        <div className="flex items-center">
          <PaletteToggle initial={palette} />
          <ThemeToggle initial={theme} />
        </div>
      </div>
    </header>
  )
}
