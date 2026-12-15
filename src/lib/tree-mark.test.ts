import { expect, it } from 'vitest'
import { TREE_MARK_TILE, treeMarkParts, treeMarkSvg } from './tree-mark'

const numbers = (d: string) => [...d.matchAll(/-?\d+(?:\.\d+)?/g)].map((m) => Number(m[0]))

/** Points a path actually passes through: M/L/H/V end points (the mark has no curves). */
const anchors = (d: string) => {
  const points: { x: number; y: number }[] = []
  let x = 0
  let y = 0
  for (const [, command, args] of d.matchAll(/([MLHV])([^MLHVZ]*)/g)) {
    const v = numbers(args)
    if (command === 'H') x = v[0]
    else if (command === 'V') y = v[0]
    else [x, y] = v
    points.push({ x, y })
  }
  return points
}

it('draws the mark in a square viewBox, in the text color by default', () => {
  const svg = treeMarkSvg()
  expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 100 100"/)
  expect(svg).toContain('stroke="currentColor"')
  expect(svg).toContain('fill="currentColor"')
  expect(svg).not.toContain('<style>')
  expect(svg).not.toContain('<rect')
})

it('lets the star on top shine in its own candle color', () => {
  expect(treeMarkParts().filter((p) => p.kind === 'fill' && p.accent)).toHaveLength(1)
  const svg = treeMarkSvg({ color: '#111111', accentColor: '#d9a02b' })
  expect(svg).toContain('color="#111111"')
  expect(svg).toContain('fill="#d9a02b"')
  // Without an accent color the star follows the text color too
  expect(treeMarkSvg()).not.toContain('#')
})

it('takes a dark-mode color for the favicon', () => {
  const svg = treeMarkSvg({ color: '#111111', darkColor: '#eeeeee' })
  expect(svg).toMatch(/@media \(prefers-color-scheme: dark\)\{svg\{color:#eeeeee\}\}/)
})

it('puts a smaller mark on a solid tile', () => {
  const svg = treeMarkSvg({ color: '#111111', background: '#f0f0f0' })
  expect(svg).toContain('<rect width="100" height="100" fill="#f0f0f0" stroke="none"/>')
  expect(svg).toContain(`translate(50 50) scale(${TREE_MARK_TILE.scale})`)
})

it('keeps the tile mark inside the safe zone of maskable icons, with some room to spare', () => {
  // Maskable icons may be cropped to a circle of 40 % of the size around the center – stay at 36 %
  for (const part of treeMarkParts()) {
    const half = part.kind === 'stroke' ? part.width / 2 : 0
    for (const { x, y } of anchors(part.d)) {
      const distance = Math.hypot(x - TREE_MARK_TILE.x, y - TREE_MARK_TILE.y) + half
      expect(distance * TREE_MARK_TILE.scale).toBeLessThanOrEqual(36)
    }
  }
})

it('stays inside its viewBox, also with the bold strokes', () => {
  for (const bold of [false, true]) {
    for (const part of treeMarkParts({ bold })) {
      const half = part.kind === 'stroke' ? part.width / 2 : 0
      for (const { x, y } of anchors(part.d)) {
        for (const v of [x, y]) {
          expect(v - half).toBeGreaterThanOrEqual(0)
          expect(v + half).toBeLessThanOrEqual(100)
        }
      }
    }
  }
})

it('draws thicker lines for small favicons', () => {
  const widths = (bold: boolean) => treeMarkParts({ bold }).flatMap((p) => (p.kind === 'stroke' ? [p.width] : []))
  widths(true).forEach((w, i) => expect(w).toBeGreaterThan(widths(false)[i]))
})

it('has no dashes or pathLength – the PNG renderer would ignore them', () => {
  expect(treeMarkSvg()).not.toContain('pathLength')
  expect(treeMarkSvg()).not.toContain('dasharray')
})
