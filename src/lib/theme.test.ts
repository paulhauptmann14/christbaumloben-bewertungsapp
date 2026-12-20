import { expect, it } from 'vitest'
import { DEFAULT_PALETTE, PALETTE_COOKIE, parsePalette, parseTheme, themeColor } from './theme'

it('accepts only light or dark', () => {
  expect(parseTheme('light')).toBe('light')
  expect(parseTheme('dark')).toBe('dark')
  expect(parseTheme('blue')).toBeUndefined()
  expect(parseTheme(undefined)).toBeUndefined()
})

it('uses red-white unless green-white was chosen on this device', () => {
  expect(PALETTE_COOKIE).toBe('cb_palette')
  expect(DEFAULT_PALETTE).toBe('red')
  expect(parsePalette('green')).toBe('green')
  expect(parsePalette('red')).toBe('red')
  expect(parsePalette('blue')).toBe('red')
  expect(parsePalette(undefined)).toBe('red')
})

it('tints the browser bars with the page background of the palette and theme', () => {
  expect(themeColor('green', 'light')).toBe('#f3f0e6')
  expect(themeColor('green', 'dark')).toBe('#0c1813')
  expect(themeColor('red', 'light')).toBe('#f7f4f3')
  expect(themeColor('red', 'dark')).toBe('#140a0b')
})
