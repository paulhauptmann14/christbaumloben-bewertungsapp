import { expect, it } from 'vitest'
import { allDoneText, countDone, progressText, ratingState } from './progress'

it('is open without a rating, done with a value for every criterion, incomplete otherwise', () => {
  expect(ratingState(undefined, 3)).toBe('open')
  expect(ratingState(0, 3)).toBe('incomplete')
  expect(ratingState(2, 3)).toBe('incomplete')
  expect(ratingState(3, 3)).toBe('done')
})

it('counts the fully rated trees', () => {
  expect(countDone([])).toBe(0)
  expect(countDone([{ state: 'done' }, { state: 'incomplete' }, { state: 'open' }, { state: 'done' }])).toBe(2)
})

it("counts the guest's own tree as done: they were there, there is just nothing to rate", () => {
  const items = [{ state: 'done' }, { state: 'own' }, { state: 'open' }] as const
  expect(countDone(items)).toBe(2)
  expect(progressText(items)).toBe('2 von 3 besucht')
  expect(allDoneText([{ state: 'done' }, { state: 'own' }])).toMatch(/^Du warst bei allen Bäumen\./)
})

it('speaks of ratings while no own tree is marked', () => {
  expect(progressText([{ state: 'done' }, { state: 'open' }])).toBe('1 von 2 bewertet')
  expect(allDoneText([{ state: 'done' }])).toMatch(/^Alles bewertet\./)
})
