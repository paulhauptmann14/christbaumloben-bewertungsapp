export const THEME_COOKIE = 'cb_theme'
export type Theme = 'light' | 'dark'

/** Page background per theme (= --background in globals.css) – browsers tint their bars with it. */
export const THEME_COLORS: Record<Theme, string> = { light: '#f3f0e6', dark: '#0c1813' }

/** Saved choice; without one the app follows the system setting. */
export function parseTheme(value: string | undefined): Theme | undefined {
  return value === 'light' || value === 'dark' ? value : undefined
}
