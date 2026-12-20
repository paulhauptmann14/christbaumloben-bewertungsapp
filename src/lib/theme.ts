export const THEME_COOKIE = 'cb_theme'
export type Theme = 'light' | 'dark'

/** Color scheme per device: red-white (HB-Club red, the default) or the original fir green-white */
export const PALETTE_COOKIE = 'cb_palette'
export type Palette = 'red' | 'green'
export const DEFAULT_PALETTE: Palette = 'red'

/** Page background per palette and theme (= --background in globals.css) – browsers tint their bars with it. */
const BAR_COLORS: Record<Palette, Record<Theme, string>> = {
  red: { light: '#f7f4f3', dark: '#140a0b' },
  green: { light: '#f3f0e6', dark: '#0c1813' },
}

export function themeColor(palette: Palette, theme: Theme): string {
  return BAR_COLORS[palette][theme]
}

/** Saved choice; without one the app follows the system setting. */
export function parseTheme(value: string | undefined): Theme | undefined {
  return value === 'light' || value === 'dark' ? value : undefined
}

/** Saved choice; without one (or an unknown value) red-white. */
export function parsePalette(value: string | undefined): Palette {
  return value === 'green' || value === 'red' ? value : DEFAULT_PALETTE
}
