import type { ReactNode } from 'react'
import type { Metadata, Viewport } from 'next'
import { cookies } from 'next/headers'
import { Newsreader } from 'next/font/google'
import { SiteFooter } from '@/components/site-footer'
import { SiteHeader } from '@/components/site-header'
import { VercelAnalytics } from '@/components/vercel-analytics'
import { PALETTE_COOKIE, THEME_COOKIE, parsePalette, parseTheme, themeColor } from '@/lib/theme'
import './globals.css'

// Serif with optical sizes for titles and tree names – only used where ui-serif (New York) is missing
const newsreader = Newsreader({ subsets: ['latin'], axes: ['opsz'], style: ['normal'], variable: '--font-newsreader' })

export const metadata: Metadata = {
  // Pages in child segments only name themselves: "Datenschutz" becomes "Datenschutz · Christbaumloben"
  title: { template: '%s · Christbaumloben', default: 'Christbaumloben' },
  description: 'Christbäume gemeinsam loben, bewerten und küren.',
}

// Safari tints its bars with theme-color: follow the in-app choice, not only the system setting
export async function generateViewport(): Promise<Viewport> {
  const jar = await cookies()
  const theme = parseTheme(jar.get(THEME_COOKIE)?.value)
  const palette = parsePalette(jar.get(PALETTE_COOKIE)?.value)
  return {
    themeColor: theme
      ? themeColor(palette, theme)
      : [
          { media: '(prefers-color-scheme: light)', color: themeColor(palette, 'light') },
          { media: '(prefers-color-scheme: dark)', color: themeColor(palette, 'dark') },
        ],
    colorScheme: theme ?? 'light dark',
  }
}

export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  // Apply the saved choice on the server – avoids a flash of the wrong colors
  const jar = await cookies()
  const theme = parseTheme(jar.get(THEME_COOKIE)?.value)
  const palette = parsePalette(jar.get(PALETTE_COOKIE)?.value)
  return (
    <html lang="de" data-theme={theme} data-palette={palette} className={newsreader.variable}>
      <body className="min-h-dvh bg-background font-sans text-foreground antialiased">
        <SiteHeader theme={theme} palette={palette} />
        {/* Own wrapper instead of overflow on body: that would propagate to the viewport */}
        <div className="overflow-x-clip">{children}</div>
        <SiteFooter />
        {/* Vercel only – the analytics endpoint doesn't exist when running in Docker */}
        {process.env.VERCEL === '1' && <VercelAnalytics />}
      </body>
    </html>
  )
}
