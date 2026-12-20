import { expect, it } from 'vitest'
import { formatTime } from './format-date'
import { timeTicks } from './time-ticks'

const at = (hhmm: string) => Date.parse(`2026-12-20T${hhmm}:00.000Z`)

it('gives at most a handful of ticks with distinct labels, also for a few minutes', () => {
  const ticks = timeTicks(at('10:01'), at('10:04'))
  const labels = ticks.map(formatTime)
  expect(ticks.length).toBeLessThanOrEqual(5)
  expect(new Set(labels).size).toBe(labels.length)
})

it('spreads full or half hours over a long evening', () => {
  const ticks = timeTicks(at('17:05'), at('22:40'))
  expect(ticks.length).toBeGreaterThanOrEqual(3)
  expect(ticks.length).toBeLessThanOrEqual(6)
  for (const t of ticks) expect(new Date(t).getUTCMinutes() % 30).toBe(0)
  expect(ticks[0]).toBeGreaterThanOrEqual(at('17:05'))
  expect(ticks.at(-1)).toBeLessThanOrEqual(at('22:40'))
})

it('copes with a single moment', () => {
  expect(timeTicks(at('20:00'), at('20:00'))).toEqual([at('20:00')])
})
