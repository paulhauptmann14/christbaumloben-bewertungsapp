import { parsePalette, parseTheme, themeColor } from '@/lib/theme'

/**
 * Tint the browser bars (Safari's toolbar, Android's status bar) with the page background, for the palette and
 * theme now set on <html>. With a saved theme there is one color; without, each meta keeps its system query.
 */
export function retintBrowserBars() {
  const root = document.documentElement
  const palette = parsePalette(root.dataset.palette)
  const theme = parseTheme(root.dataset.theme)
  document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
    if (theme) {
      meta.removeAttribute('media')
      meta.setAttribute('content', themeColor(palette, theme))
    } else {
      const media = meta.getAttribute('media') ?? ''
      meta.setAttribute('content', themeColor(palette, media.includes('dark') ? 'dark' : 'light'))
    }
  })
}
