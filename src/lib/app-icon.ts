import { treeMarkSvg } from './tree-mark'

/**
 * Concrete values of the red-white theme tokens in globals.css (the default palette, HB-Club red) – icons and
 * share images can't use CSS variables, so they always show the default palette.
 */
export const APP_ICON_COLORS = {
  fir: '#be1623',
  firDark: '#ff6b73',
  gold: '#d9a02b',
  paper: '#ffffff',
  background: '#f7f4f3',
} as const

/**
 * The tree mark as app icon. Without a background it is the favicon: transparent, drawn bold so it
 * still reads at 16 px, light fir in dark mode (browser tab). With a background it becomes a solid
 * tile – a white tree on the red tile, like the club logo – with room for the maskable crop (home screen icons).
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
