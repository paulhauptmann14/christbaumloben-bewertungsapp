import { describe, expect, it } from 'vitest'
import {
  checkMainStars,
  isNextSignal,
  isRedirectError,
  parseQueue,
  pendingKey,
  PENDING_MAX_AGE_MS,
  ratingFields,
  removePending,
  serializeQueue,
  toFormData,
  upsertPending,
  type PendingRating,
} from './pending-ratings'

const NOW = Date.UTC(2026, 11, 20, 20, 0)
const TREE_A = '11111111-1111-4111-8111-111111111111'
const TREE_B = '22222222-2222-4222-8222-222222222222'
const entry = (treeId: string, position: number, savedAt = NOW, fields: [string, string][] = [['c_c1', '4']]): PendingRating => ({
  treeId,
  position,
  fields,
  savedAt,
})

describe('pendingKey', () => {
  it('is one key per round', () => {
    expect(pendingKey('8GXBW5')).toBe('cb_pending_ratings:8GXBW5')
    expect(pendingKey('8GXBW5')).not.toBe(pendingKey('ABCDEF'))
  })
})

describe('ratingFields / toFormData', () => {
  it('keeps exactly the fields the save needs, in order', () => {
    const fd = new FormData()
    fd.set('c_c1', '4')
    fd.set('c_c2', '')
    fd.set('praise', 'Schön!')
    fd.set('beer', '2')
    fd.set('schnaps', '')
    fd.set('beerName', 'Helles')
    fd.set('schnapsName', 'Williams')
    // React and others may add their own fields – they never end up on the phone
    fd.set('$ACTION_ID_abc', '')
    fd.set('name', 'Anna')
    expect(ratingFields(fd)).toEqual([
      ['c_c1', '4'],
      ['c_c2', ''],
      ['praise', 'Schön!'],
      ['beer', '2'],
      ['schnaps', ''],
      ['beerName', 'Helles'],
      ['schnapsName', 'Williams'],
    ])
  })

  it('skips files', () => {
    const fd = new FormData()
    fd.set('praise', new Blob(['x']))
    expect(ratingFields(fd)).toEqual([])
  })

  it('turns the fields back into a form', () => {
    const fd = toFormData([
      ['c_c1', '4'],
      ['praise', 'Schön!'],
    ])
    expect(fd.get('c_c1')).toBe('4')
    expect(fd.get('praise')).toBe('Schön!')
    expect([...fd.keys()]).toEqual(['c_c1', 'praise'])
  })
})

describe('upsertPending / removePending', () => {
  it('adds ratings of other trees', () => {
    expect(upsertPending([entry(TREE_A, 1)], entry(TREE_B, 2))).toEqual([entry(TREE_A, 1), entry(TREE_B, 2)])
  })

  it('replaces the queued rating of the same tree with the newer save', () => {
    const newer = entry(TREE_A, 1, NOW + 1000, [['c_c1', '5']])
    expect(upsertPending([entry(TREE_A, 1), entry(TREE_B, 2)], newer)).toEqual([entry(TREE_B, 2), newer])
  })

  it('removes a tree, or only the very save that was sent', () => {
    const queue = [entry(TREE_A, 1), entry(TREE_B, 2)]
    expect(removePending(queue, TREE_A)).toEqual([entry(TREE_B, 2)])
    expect(removePending(queue, TREE_A, NOW)).toEqual([entry(TREE_B, 2)])
    // A newer save arrived while the old one was on its way: keep it
    expect(removePending(queue, TREE_A, NOW - 1)).toEqual(queue)
  })
})

describe('parseQueue / serializeQueue', () => {
  it('round-trips', () => {
    const queue = [entry(TREE_A, 1), entry(TREE_B, 2)]
    expect(parseQueue(serializeQueue(queue), NOW)).toEqual(queue)
  })

  it('is empty for nothing, broken or foreign data', () => {
    for (const raw of [null, '', 'nope', '{}', '42', 'null', '[1,"x",null]']) expect(parseQueue(raw, NOW)).toEqual([])
  })

  it('drops entries that are not ratings', () => {
    const raw = JSON.stringify([
      entry(TREE_A, 1),
      { ...entry(TREE_B, 2), treeId: 5 },
      { ...entry(TREE_B, 2), position: 0 },
      { ...entry(TREE_B, 2), position: 1.5 },
      { ...entry(TREE_B, 2), savedAt: 'gestern' },
      { ...entry(TREE_B, 2), fields: [['c_c1', 4]] },
      { ...entry(TREE_B, 2), fields: 'c_c1=4' },
    ])
    expect(parseQueue(raw, NOW)).toEqual([entry(TREE_A, 1)])
  })

  it('discards entries older than 24 hours', () => {
    expect(PENDING_MAX_AGE_MS).toBe(24 * 60 * 60 * 1000)
    const raw = serializeQueue([entry(TREE_A, 1, NOW - PENDING_MAX_AGE_MS - 1), entry(TREE_B, 2, NOW - PENDING_MAX_AGE_MS)])
    expect(parseQueue(raw, NOW)).toEqual([entry(TREE_B, 2, NOW - PENDING_MAX_AGE_MS)])
  })

  it('keeps only the newest save per tree', () => {
    const raw = serializeQueue([entry(TREE_A, 1, NOW), entry(TREE_A, 1, NOW - 5)])
    expect(parseQueue(raw, NOW)).toEqual([entry(TREE_A, 1, NOW)])
  })
})

describe('checkMainStars', () => {
  const criteria = [
    { id: 'a', name: 'Geruch' },
    { id: 'b', name: 'Geschmack' },
  ]

  it('is null when every main criterion has stars', () => {
    expect(checkMainStars(toFormData([['c_a', '4'], ['c_b', '2']]), criteria)).toBeNull()
  })

  it('answers like the server for missing stars', () => {
    expect(checkMainStars(toFormData([['c_a', '4'], ['c_b', '']]), criteria)).toEqual({
      fieldErrors: { c_b: ['Bitte vergib Sterne.'] },
      message: 'Bei Geschmack fehlen noch Sterne.',
    })
    expect(checkMainStars(new FormData(), criteria)?.message).toBe('Bei Geruch und Geschmack fehlen noch Sterne.')
  })
})

describe('isNextSignal', () => {
  it('is a redirect or a 404 of Next, not a failure', () => {
    expect(isNextSignal(Object.assign(new Error('x'), { digest: 'NEXT_REDIRECT;push;/runde/X;307;' }))).toBe(true)
    expect(isNextSignal(Object.assign(new Error('x'), { digest: 'NEXT_HTTP_ERROR_FALLBACK;404' }))).toBe(true)
    // An error on the server has a digest, too
    expect(isNextSignal(Object.assign(new Error('x'), { digest: '2338462' }))).toBe(false)
    expect(isNextSignal(new TypeError('Failed to fetch'))).toBe(false)
  })
})

describe('isRedirectError', () => {
  it('recognizes the redirect a saved rating answers with', () => {
    expect(isRedirectError(Object.assign(new Error('NEXT_REDIRECT'), { digest: 'NEXT_REDIRECT;push;/runde/X;307;' }))).toBe(true)
    expect(isRedirectError(new Error('NEXT_REDIRECT'))).toBe(false)
    expect(isRedirectError(new TypeError('Failed to fetch'))).toBe(false)
    expect(isRedirectError(null)).toBe(false)
  })
})
