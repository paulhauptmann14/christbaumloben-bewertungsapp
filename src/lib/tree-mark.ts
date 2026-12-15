/**
 * The logo: a stylized fir in three tiers with a small candlelight star on top.
 * One geometry for the header (<TreeMark>), the favicon, the home screen icons and the share image.
 */

export type TreeMarkPart =
  | { kind: 'fill'; d: string; opacity?: number; accent?: boolean }
  | { kind: 'stroke'; d: string; width: number }

// Straight lines only: three tiers that step in at the notches, then the trunk
const TREE = 'M50 18 L36 40 H43 L28 62 H38 L21 84 H79 L62 62 H72 L57 40 H64 Z'
const TRUNK = 'M50 84 V92'
// Four-pointed star, the candlelight on top of the tree
const STAR = 'M50 2 L52.2 5.8 L58 8 L52.2 10.2 L50 14 L47.8 10.2 L42 8 L47.8 5.8 Z'

export function treeMarkParts({ bold = false }: { bold?: boolean } = {}): TreeMarkPart[] {
  // Favicon (≤ 32 px): thicker lines, the tiers still read at 16 px
  const width = bold ? 8.5 : 5.5
  return [
    { kind: 'fill', d: TREE, opacity: 0.16 },
    { kind: 'stroke', d: `${TREE} ${TRUNK}`, width },
    { kind: 'fill', d: STAR, accent: true },
  ]
}

/**
 * The mark on a solid tile: scaled around the middle of the drawing (y 2–92), so it sits optically
 * centered and well inside the circle of 80 % that maskable icons may be cropped to.
 */
export const TREE_MARK_TILE = { scale: 0.68, x: 50, y: 47 } as const

/** SVG attributes of one part, in the same form for the markup string and the React component. */
export function treeMarkPartAttributes(part: TreeMarkPart, accentColor?: string): Record<string, string | number> {
  return part.kind === 'fill'
    ? {
        d: part.d,
        fill: part.accent && accentColor ? accentColor : 'currentColor',
        ...(part.opacity !== undefined && { fillOpacity: part.opacity }),
        stroke: 'none',
      }
    : { d: part.d, strokeWidth: part.width }
}

/** Root attributes shared by all paths: outlines in the text color, round ends. */
export const TREE_MARK_ROOT = {
  viewBox: '0 0 100 100',
  fill: 'none',
  stroke: 'currentColor',
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const

const kebab = (name: string) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
const attrs = (record: Record<string, string | number>) =>
  Object.entries(record)
    .map(([k, v]) => ` ${kebab(k)}="${v}"`)
    .join('')

export type TreeMarkSvgOptions = {
  /** Paint of the mark; without it the mark follows `currentColor` of the embedding page. */
  color?: string
  /** Paint of the star; without it the star follows the mark. */
  accentColor?: string
  /** Paint in dark mode – for the transparent favicon, which can't read the page's theme. */
  darkColor?: string
  /** Solid tile behind a smaller mark (home screen icons, maskable safe zone). */
  background?: string
  /** Thicker strokes for ≤ 32 px. */
  bold?: boolean
}

/** The mark as standalone SVG markup (favicon, PNG icons, share image). */
export function treeMarkSvg({ color, accentColor, darkColor, background, bold = false }: TreeMarkSvgOptions = {}): string {
  const { viewBox, ...root } = TREE_MARK_ROOT
  const paths = treeMarkParts({ bold })
    .map((part) => `<path${attrs(treeMarkPartAttributes(part, accentColor))}/>`)
    .join('')
  const { scale, x, y } = TREE_MARK_TILE
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}"${color ? ` color="${color}"` : ''}${attrs(root)}>`,
    darkColor ? `<style>@media (prefers-color-scheme: dark){svg{color:${darkColor}}}</style>` : '',
    background ? `<rect width="100" height="100" fill="${background}" stroke="none"/>` : '',
    background ? `<g transform="translate(50 50) scale(${scale}) translate(${-x} ${-y})">${paths}</g>` : paths,
    '</svg>',
  ].join('')
}
