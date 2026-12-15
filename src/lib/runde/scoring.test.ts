import { describe, expect, it } from 'vitest'
import { PRESETS } from './presets'
import { formatPoints, scoring } from './scoring'

describe('scoring', () => {
  it('shares the 5-point scale equally in the classic preset', () => {
    const s = scoring('five', PRESETS.classic.criteria)
    expect(s).toMatchObject({ max: 5, base: 0, equalWeights: true })
    expect(s.criteria.map((c) => c.share)).toEqual([1 / 5, 1 / 5, 1 / 5, 1 / 5, 1 / 5])
  })

  it('weights criteria by their weight when they differ', () => {
    const s = scoring('five', [{ name: 'Schmuck', weight: 3 }, { name: 'Spitze', weight: 1 }])
    expect(s.equalWeights).toBe(false)
    expect(s.criteria.map((c) => c.share)).toEqual([0.75, 0.25])
  })
})

it('formats points with at most one decimal', () => {
  expect(formatPoints(20)).toBe('20')
  expect(formatPoints(16.666)).toBe('16,7')
})
