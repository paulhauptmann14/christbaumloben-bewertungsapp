import { expect, it } from 'vitest'
import { starLabel } from './star-labels'

it('names every step of the 1–5 star scale with praise only', () => {
  expect([1, 2, 3, 4, 5].map(starLabel)).toEqual(['Auch schön!', 'Hübsch', 'Schön', 'Prächtig', 'Traumbaum'])
})

it('has no label for unset or out-of-range values', () => {
  expect(starLabel(null)).toBeNull()
  expect(starLabel(0)).toBeNull()
  expect(starLabel(6)).toBeNull()
})
