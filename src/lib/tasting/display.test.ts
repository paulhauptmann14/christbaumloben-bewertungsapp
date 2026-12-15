import { expect, it } from 'vitest'
import { wineTitle } from './display'

const wine = { position: 2, name: 'Nordmanntanne', description: null }

it('uses the name as title', () => {
  expect(wineTitle(wine)).toEqual({ title: 'Nordmanntanne', description: null })
})

it('returns the description on its own and treats an empty one as missing', () => {
  expect(wineTitle({ ...wine, description: 'Dicht & gerade' }).description).toBe('Dicht & gerade')
  expect(wineTitle({ ...wine, description: '' }).description).toBeNull()
})
