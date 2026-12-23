import { expect, it } from 'vitest'
import { SPECIES_LABELS, TREE_SPECIES, parseSpecies } from './species'

it('labels every species', () => {
  expect(TREE_SPECIES).toEqual([
    'nordmann',
    'fichte',
    'blaufichte',
    'nobilis',
    'kiefer',
    'douglasie',
    'birke',
    'kuenstlich',
    'andere',
  ])
  expect(Object.values(SPECIES_LABELS)).toEqual([
    'Nordmanntanne',
    'Fichte',
    'Blaufichte',
    'Nobilistanne',
    'Kiefer',
    'Douglasie',
    'Birke',
    'Künstlich',
    'Andere',
  ])
  expect(SPECIES_LABELS.nordmann).toBe('Nordmanntanne')
})

it('parses known species and rejects everything else', () => {
  expect(parseSpecies('kuenstlich')).toBe('kuenstlich')
  expect(parseSpecies('palme')).toBeNull()
  expect(parseSpecies('')).toBeNull()
  expect(parseSpecies(null)).toBeNull()
})
