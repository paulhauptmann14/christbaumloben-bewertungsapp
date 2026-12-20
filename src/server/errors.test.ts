import { expect, it } from 'vitest'
import { raise } from './errors'
import { PhotoLimitError, RoundFinishedError, TreeGoneError } from './structure'
import { PHOTO_LIMIT_HINT, TREE_ROUND_FINISHED_HINT } from '@/lib/runde/rules'

it('turns the round_finished error of add_tree into RoundFinishedError', () => {
  expect(() => raise({ message: 'round_finished' })).toThrow(RoundFinishedError)
  expect(() => raise({ message: 'round_finished' })).toThrow(TREE_ROUND_FINISHED_HINT)
})

it('turns the refusals of add_tree_photo into typed errors', () => {
  expect(() => raise({ message: 'photo_limit' })).toThrow(PhotoLimitError)
  expect(() => raise({ message: 'photo_limit' })).toThrow(PHOTO_LIMIT_HINT)
  expect(() => raise({ message: 'tree_gone' })).toThrow(TreeGoneError)
})

it('keeps other errors as plain errors', () => {
  expect(() => raise({ message: 'boom' })).toThrow('boom')
  expect(() => raise({ message: 'boom' })).not.toThrow(RoundFinishedError)
})
