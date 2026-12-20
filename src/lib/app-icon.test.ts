import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { APP_ICON_COLORS, appIconSvg } from './app-icon'
import { treeMarkSvg } from './tree-mark'

it('draws the bold tree mark in the fir color as favicon, with a golden star', () => {
  const svg = appIconSvg()
  expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 100 100"/)
  expect(svg).toContain(`color="${APP_ICON_COLORS.fir}"`)
  expect(svg).toContain(`fill="${APP_ICON_COLORS.gold}"`)
  expect(svg).toBe(
    treeMarkSvg({
      color: APP_ICON_COLORS.fir,
      accentColor: APP_ICON_COLORS.gold,
      darkColor: APP_ICON_COLORS.firDark,
      bold: true,
    }),
  )
})

it('switches to the light fir in dark mode only without a background', () => {
  expect(appIconSvg()).toContain(`prefers-color-scheme: dark){svg{color:${APP_ICON_COLORS.firDark}}}`)
  const tile = appIconSvg({ background: APP_ICON_COLORS.fir })
  expect(tile).not.toContain('prefers-color-scheme')
  expect(tile).toContain(`fill="${APP_ICON_COLORS.fir}"`)
  // Paper-white tree on the fir tile
  expect(tile).toContain(`color="${APP_ICON_COLORS.paper}"`)
})

it('matches the checked-in favicon', () => {
  // src/app/icon.svg is generated from appIconSvg() – regenerate it when the mark changes:
  // npx tsx -e "import('./src/lib/app-icon.ts').then(m => process.stdout.write(m.appIconSvg() + '\n'))" > src/app/icon.svg
  expect(readFileSync('src/app/icon.svg', 'utf8')).toBe(`${appIconSvg()}\n`)
})

it('uses the HB-Club red of the default red-white palette, in step with globals.css', () => {
  expect(APP_ICON_COLORS).toMatchObject({ fir: '#be1623', firDark: '#ff6b73', paper: '#ffffff', background: '#f7f4f3' })
  const css = readFileSync('src/app/globals.css', 'utf8')
  expect(css).toContain(`--fir: light-dark(${APP_ICON_COLORS.fir}, ${APP_ICON_COLORS.firDark});`)
  expect(css).toContain(`--background: light-dark(${APP_ICON_COLORS.background}, `)
})
