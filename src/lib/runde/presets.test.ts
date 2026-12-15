import { describe, expect, it } from 'vitest'
import { PRESET_KEYS, PRESETS, detectPreset, matchesPreset, ratingSystemLabel } from './presets'

const names = (key: (typeof PRESET_KEYS)[number]) => PRESETS[key].criteria.map((c) => c.name)
const asRows = (key: (typeof PRESET_KEYS)[number]) => PRESETS[key].criteria.map((c) => ({ ...c }))

it('offers simple, classic and schnaps, all rated out of five', () => {
  expect(PRESET_KEYS).toEqual(['simple', 'classic', 'schnaps'])
  for (const key of PRESET_KEYS) expect(PRESETS[key].scale).toBe('five')
  expect(PRESETS.simple.label).toBe('Einfach')
  expect(PRESETS.classic.label).toBe('Klassisch')
  expect(PRESETS.schnaps.label).toBe('Mit Schnaps')
})

it('lists the criteria of each preset with equal weights', () => {
  expect(names('simple')).toEqual(['Gesamteindruck'])
  expect(names('classic')).toEqual(['Wuchs & Form', 'Schmuck', 'Beleuchtung', 'Spitze', 'Gesamteindruck'])
  expect(PRESETS.schnaps.criteria.at(-1)?.name).toBe('Schnaps des Hauses')
  expect(names('schnaps').slice(0, 5)).toEqual(names('classic'))
  for (const key of PRESET_KEYS) expect(PRESETS[key].criteria.every((c) => c.weight === 1)).toBe(true)
})

describe('detecting the current rating system', () => {
  it('recognizes every preset from its scale and criteria', () => {
    for (const key of PRESET_KEYS) expect(detectPreset('five', asRows(key))).toBe(key)
  })

  it('tells classic and schnaps apart although one extends the other', () => {
    expect(detectPreset('five', asRows('classic'))).toBe('classic')
    expect(detectPreset('five', asRows('schnaps'))).toBe('schnaps')
  })

  it('treats renamed, reweighted or added criteria as custom (order does not matter)', () => {
    expect(detectPreset('five', [{ name: 'Nadeln', weight: 1 }, ...asRows('classic').slice(1)])).toBeNull()
    expect(detectPreset('five', [{ name: 'Schmuck', weight: 2 }, ...asRows('classic').slice(1)])).toBeNull()
    expect(detectPreset('five', [...asRows('classic'), { name: 'Duft', weight: 1 }])).toBeNull()
    expect(detectPreset('five', asRows('classic').reverse())).toBe('classic')
    expect(matchesPreset('classic', 'five', asRows('classic'))).toBe(true)
  })

  it('names the system for display', () => {
    expect(ratingSystemLabel('five', asRows('schnaps'))).toBe('Mit Schnaps')
    expect(ratingSystemLabel('five', asRows('simple'))).toBe('Einfach')
    expect(ratingSystemLabel('five', [{ name: 'Eigen', weight: 1 }])).toBe('Eigene Kriterien')
    expect(ratingSystemLabel('five', [])).toBe('Eigene Kriterien')
  })
})
