import { treeMarkSvg } from './tree-mark'

/** Concrete values of the theme tokens in globals.css – icons can't use CSS variables. */
export const APP_ICON_COLORS = {
  fir: '#24493a',
  firDark: '#8fc4a8',
  gold: '#d9a02b',
  paper: '#f3f0e6',
  background: '#f3f0e6',
} as const

/**
 * The tree mark as app icon. Without a background it is the favicon: transparent, drawn bold so it
 * still reads at 16 px, light fir in dark mode (browser tab). With a background it becomes a solid
 * tile – paper-white fir on the tile color – with room for the maskable crop (home screen icons).
 */
export function appIconSvg({ background }: { background?: string } = {}): string {
  return background
    ? treeMarkSvg({ color: APP_ICON_COLORS.paper, accentColor: APP_ICON_COLORS.gold, background })
    : treeMarkSvg({
        color: APP_ICON_COLORS.fir,
        accentColor: APP_ICON_COLORS.gold,
        darkColor: APP_ICON_COLORS.firDark,
        bold: true,
      })
}

/** SVG markup as data URI for <img> inside ImageResponse. */
export const svgDataUri = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`

/** As data URI for <img> inside ImageResponse. */
export const appIconDataUri = (background?: string) => svgDataUri(appIconSvg({ background }))
