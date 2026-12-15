// @vitest-environment jsdom
import { render } from '@testing-library/react'
import { expect, it } from 'vitest'
import { treeMarkParts, treeMarkSvg } from '@/lib/tree-mark'
import { CornerTree, TreeMark } from './tree-mark'

const attributes = (path: Element) =>
  Object.fromEntries(Array.from(path.attributes, (a) => [a.name, a.value]).filter(([name]) => name !== 'style'))

it('draws the same paths as the icon markup, hidden from screen readers', () => {
  const { container } = render(<TreeMark className="size-7" />)
  const svg = container.querySelector('svg')!
  expect(svg.getAttribute('aria-hidden')).toBe('true')
  expect(svg.getAttribute('viewBox')).toBe('0 0 100 100')
  expect(svg.getAttribute('stroke')).toBe('currentColor')
  expect(svg.getAttribute('class')).toBe('size-7')
  const paths = Array.from(svg.querySelectorAll('path'))
  expect(paths).toHaveLength(treeMarkParts().length)
  // Same element markup as the standalone SVG (favicon, PNG icons)
  const standalone = new DOMParser().parseFromString(treeMarkSvg(), 'image/svg+xml')
  expect(paths.map(attributes)).toEqual(Array.from(standalone.querySelectorAll('path'), attributes))
})

it('colors the star with the gold token, the rest follows the text color', () => {
  const { container } = render(<TreeMark />)
  const styled = container.querySelectorAll('path[style]')
  expect(styled).toHaveLength(1)
  expect((styled[0] as SVGElement).style.color).toBe('var(--gold)')
})

it('draws a large faint tree in the page corner, one small SVG per breakpoint', () => {
  const { container } = render(<CornerTree />)
  expect(container.querySelectorAll('svg')).toHaveLength(2)
  container.querySelectorAll('svg').forEach((svg) => expect(svg.getAttribute('aria-hidden')).toBe('true'))
})
