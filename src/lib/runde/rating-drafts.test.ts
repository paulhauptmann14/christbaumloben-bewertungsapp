import { describe, expect, it } from 'vitest'
import { applyDraft, DRAFT_MAX_AGE_MS, parseDrafts, sameFields, toFields, upsertDraft, type RatingDraft } from './rating-drafts'

const NOW = Date.UTC(2026, 11, 21, 20, 0)
const draft = (treeId: string, savedAt = NOW): RatingDraft => ({ treeId, fields: { c_a: '4' }, base: { c_a: '' }, savedAt })

describe('parseDrafts', () => {
  it('drops broken and expired drafts', () => {
    const raw = JSON.stringify([draft('a'), draft('b', NOW - DRAFT_MAX_AGE_MS - 1), { treeId: 'c' }, null, { ...draft('d'), fields: { c_a: 4 } }])
    expect(parseDrafts(raw, NOW)).toEqual([draft('a')])
  })
  it('survives foreign content', () => {
    for (const raw of [null, '', '{', '{}', '7']) expect(parseDrafts(raw, NOW)).toEqual([])
  })
})

it('keeps one draft per tree', () => {
  expect(upsertDraft([draft('a', 1), draft('b', 1)], draft('a', 2))).toEqual([draft('b', 1), draft('a', 2)])
})

describe('sameFields', () => {
  it('ignores what the save drops anyway: outer spaces, line break style, empty against missing', () => {
    expect(sameFields({ praise: ' Schön\r\nhell ', beer: '' }, { praise: 'Schön\nhell' })).toBe(true)
    expect(sameFields({ c_a: '4' }, { c_a: '5' })).toBe(false)
    expect(sameFields({ c_a: '4' }, {})).toBe(false)
  })
})

describe('applyDraft', () => {
  it('brings back what the guest changed, including cleared fields', () => {
    const d = { ...draft('a'), base: { c_a: '2', praise: 'Alt' }, fields: { c_a: '4', praise: '' } }
    expect(applyDraft({ c_a: '2', praise: 'Alt', beer: '1' }, d)).toEqual({ c_a: '4', praise: '', beer: '1' })
  })
  it('leaves untouched fields at their newest state (the drink count went on at other trees)', () => {
    const d = { ...draft('a'), base: { c_a: '', beer: '2' }, fields: { c_a: '4', beer: '2' } }
    expect(applyDraft({ c_a: '', beer: '3' }, d)).toEqual({ c_a: '4', beer: '3' })
  })
})

it('turns [name, value] pairs into fields', () => {
  expect(toFields([['c_a', '4'], ['praise', '']])).toEqual({ c_a: '4', praise: '' })
})
