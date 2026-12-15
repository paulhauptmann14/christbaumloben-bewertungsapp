import { expect, it } from 'vitest'
import { redactRoundCode } from './analytics'

it('replaces the round code in paths', () => {
  expect(redactRoundCode('https://x.app/runde/8GXBW5/baum/2?saved=1'))
    .toBe('https://x.app/runde/[code]/baum/2?saved=1')
  expect(redactRoundCode('https://x.app/runde/8GXBW5')).toBe('https://x.app/runde/[code]')
})

it('replaces the round code in the manage query', () => {
  expect(redactRoundCode('https://x.app/manage?code=8GXBW5')).toBe('https://x.app/manage?code=%5Bcode%5D')
})

it('replaces the rejoin token – it signs a guest in', () => {
  expect(redactRoundCode('https://x.app/runde/8GXBW5/rejoin/6f1c1a5e-1111-4222-8333-944455556666.abcdefghijklmnopqrstuv'))
    .toBe('https://x.app/runde/[code]/rejoin/[token]')
})

it('leaves other urls alone', () => {
  expect(redactRoundCode('https://x.app/new')).toBe('https://x.app/new')
})
