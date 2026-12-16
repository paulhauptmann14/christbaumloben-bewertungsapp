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

  it('shares the points over the main criteria only and describes the bonus', () => {
    const s = scoring('five', PRESETS.detailed.criteria)
    expect(s.criteria).toHaveLength(7)
    expect(s.criteria.every((c) => c.share === 1 / 7)).toBe(true)
    expect(s.bonus).toEqual({
      names: ['Zusätzliche Elemente (Krippe etc.)', 'USPs & Easter Eggs'],
      perStar: 0.1,
      max: 1,
    })
  })

  it('has no bonus without bonus criteria', () => {
    expect(scoring('five', PRESETS.classic.criteria).bonus).toBeNull()
  })
})

it('formats points with at most one decimal', () => {
  expect(formatPoints(20)).toBe('20')
  expect(formatPoints(16.666)).toBe('16,7')
})
