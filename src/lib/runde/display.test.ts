import { expect, it } from 'vitest'
import { formatHeight, treeFacts, treeTitle } from './display'

const tree = { position: 2, name: 'Familie Huber', description: null, species: null, heightCm: null }

it('uses the name as title', () => {
  expect(treeTitle(tree)).toEqual({ title: 'Familie Huber', facts: null, description: null })
})

it('returns the description on its own and treats an empty one as missing', () => {
  expect(treeTitle({ ...tree, description: 'Nur Strohsterne' }).description).toBe('Nur Strohsterne')
  expect(treeTitle({ ...tree, description: '' }).description).toBeNull()
})

it('formats the height in metres with a decimal comma', () => {
  expect(formatHeight(220)).toBe('2,20 m')
  expect(formatHeight(185)).toBe('1,85 m')
  expect(formatHeight(30)).toBe('0,30 m')
  expect(formatHeight(600)).toBe('6,00 m')
})

it('joins species and height into one line and skips what is missing', () => {
  expect(treeFacts({ species: 'nordmann', heightCm: 220 })).toBe('Nordmanntanne · 2,20 m')
  expect(treeFacts({ species: 'kuenstlich', heightCm: null })).toBe('Künstlich')
  expect(treeFacts({ species: null, heightCm: 180 })).toBe('1,80 m')
  expect(treeFacts({ species: null, heightCm: null })).toBeNull()
  expect(treeTitle({ ...tree, species: 'fichte', heightCm: 250 }).facts).toBe('Fichte · 2,50 m')
})
