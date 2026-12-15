// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { TreeListItem } from '@/server/participant-view'
import { TreeList, TreeRingStrip } from './tree-list'

const named: TreeListItem = {
  position: 3,
  title: 'Familie Huber',
  facts: null,
  description: null,
  photoUrl: null,
  state: 'done',
  href: '/runde/ABC123/baum/3',
}
const numbered: TreeListItem = { ...named, title: 'Baum #3' }

it('reads the tree number before the name in the list', () => {
  render(<TreeList items={[named]} />)
  expect(screen.getByRole('link')).toHaveAccessibleName(/^Baum #3:\s?Familie Huber/)
})

it('does not repeat the number when the title already is the number', () => {
  render(<TreeList items={[numbered]} />)
  const link = screen.getByRole('link')
  expect(link).toHaveAccessibleName(/^Baum #3/)
  expect(link.textContent?.match(/Baum #3/g)).toHaveLength(1)
})

it('names number and tree in the ring strip', () => {
  const { rerender } = render(<TreeRingStrip items={[named]} />)
  expect(screen.getByRole('link')).toHaveAccessibleName('Baum #3: Familie Huber, bewertet')
  rerender(<TreeRingStrip items={[numbered]} />)
  expect(screen.getByRole('link')).toHaveAccessibleName('Baum #3, bewertet')
})

it('shows species and height as a detail line', () => {
  render(<TreeList items={[{ ...named, facts: 'Nordmanntanne · 2,20 m' }]} />)
  expect(screen.getByText('Nordmanntanne · 2,20 m')).toBeInTheDocument()
})

it('shows a small photo before the name when the tree has one', () => {
  const { container } = render(<TreeList items={[{ ...named, photoUrl: 'https://x.supabase.co/sign/a.jpg?token=t' }]} />)
  const img = container.querySelector('img')!
  expect(img).toHaveAttribute('src', 'https://x.supabase.co/sign/a.jpg?token=t')
  expect(img).toHaveAttribute('loading', 'lazy')
  expect(img).toHaveAttribute('decoding', 'async')
  // Decorative here: the link's name stays "Baum #3: Familie Huber"
  expect(screen.getByRole('link')).toHaveAccessibleName(/^Baum #3:\s?Familie Huber/)
})

it('has no image without a photo', () => {
  const { container } = render(<TreeList items={[named]} />)
  expect(container.querySelector('img')).toBeNull()
})
