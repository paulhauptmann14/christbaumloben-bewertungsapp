import { describe, expect, it } from 'vitest'
import { DEFAULT_PRESET, PRESET_KEYS, PRESETS, detectPreset, matchesPreset, ratingSystemLabel } from './presets'

const names = (key: (typeof PRESET_KEYS)[number]) => PRESETS[key].criteria.map((c) => c.name)
const asRows = (key: (typeof PRESET_KEYS)[number]) => PRESETS[key].criteria.map((c) => ({ ...c }))

it('offers detailed, simple and classic, all rated out of five', () => {
  expect(PRESET_KEYS).toEqual(['detailed', 'simple', 'classic'])
  for (const key of PRESET_KEYS) expect(PRESETS[key].scale).toBe('five')
  expect(PRESETS.detailed.label).toBe('Ausführlich')
  expect(PRESETS.detailed.hint).toBe('Sieben Kriterien von Nadeldichte bis Baumspitze, dazu freiwillige Zusatzpunkte.')
  expect(PRESETS.simple.label).toBe('Einfach')
  expect(PRESETS.classic.label).toBe('Klassisch')
  expect(DEFAULT_PRESET).toBe('detailed')
})

it('lists the criteria of each preset with equal weights', () => {
  expect(names('simple')).toEqual(['Gesamteindruck'])
  expect(names('classic')).toEqual(['Wuchs & Form', 'Schmuck', 'Beleuchtung', 'Spitze', 'Gesamteindruck'])
  for (const key of PRESET_KEYS) expect(PRESETS[key].criteria.every((c) => c.weight === 1)).toBe(true)
})

it('Ausführlich has 7 main criteria and 2 bonus criteria', () => {
  const main = PRESETS.detailed.criteria.filter((c) => !('bonus' in c && c.bonus))
  const bonus = PRESETS.detailed.criteria.filter((c) => 'bonus' in c && c.bonus)
  expect(main.map((c) => c.name)).toEqual([
    'Nadeldichte',
    'Beleuchtung',
    'Baumschmuck',
    'Form & Symmetrie',
    'Größe im Verhältnis zum Raum',
    'Geruch',
    'Gestaltung Baumspitze',
  ])
  expect(bonus.map((c) => c.name)).toEqual(['Zusätzliche Elemente (Krippe etc.)', 'USPs & Easter Eggs'])
  // bonus entries come after the main ones
  expect(PRESETS.detailed.criteria.slice(-2)).toEqual(bonus)
})

describe('detecting the current rating system', () => {
  it('recognizes every preset from its scale and criteria', () => {
    for (const key of PRESET_KEYS) expect(detectPreset('five', asRows(key))).toBe(key)
  })

  it('tells presets apart by the bonus flag', () => {
    expect(detectPreset('five', asRows('detailed'))).toBe('detailed')
    const noBonus = asRows('detailed').map(({ name, weight }) => ({ name, weight }))
    expect(detectPreset('five', noBonus)).toBeNull()
    expect(matchesPreset('detailed', 'five', asRows('detailed').map((c) => ({ ...c, bonus: 'bonus' in c ? c.bonus : false })))).toBe(true)
  })

  it('treats renamed, reweighted or added criteria as custom (order does not matter)', () => {
    expect(detectPreset('five', [{ name: 'Nadeln', weight: 1 }, ...asRows('classic').slice(1)])).toBeNull()
    expect(detectPreset('five', [{ name: 'Schmuck', weight: 2 }, ...asRows('classic').slice(1)])).toBeNull()
    expect(detectPreset('five', [...asRows('classic'), { name: 'Duft', weight: 1 }])).toBeNull()
    expect(detectPreset('five', asRows('classic').reverse())).toBe('classic')
    expect(matchesPreset('classic', 'five', asRows('classic'))).toBe(true)
  })

  it('names the system for display', () => {
    expect(ratingSystemLabel('five', asRows('detailed'))).toBe('Ausführlich')
    expect(ratingSystemLabel('five', asRows('simple'))).toBe('Einfach')
    expect(ratingSystemLabel('five', [{ name: 'Eigen', weight: 1 }])).toBe('Eigene Kriterien')
    expect(ratingSystemLabel('five', [])).toBe('Eigene Kriterien')
  })
})
