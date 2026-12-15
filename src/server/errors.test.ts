import { expect, it } from 'vitest'
import { raise } from './errors'
import { RoundFinishedError } from './structure'
import { TREE_ROUND_FINISHED_HINT } from '@/lib/runde/rules'

it('turns the round_finished error of add_tree into RoundFinishedError', () => {
  expect(() => raise({ message: 'round_finished' })).toThrow(RoundFinishedError)
  expect(() => raise({ message: 'round_finished' })).toThrow(TREE_ROUND_FINISHED_HINT)
})

it('keeps other errors as plain errors', () => {
  expect(() => raise({ message: 'boom' })).toThrow('boom')
  expect(() => raise({ message: 'boom' })).not.toThrow(RoundFinishedError)
})
