// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { ActionState } from '@/lib/action-state'
import { pendingKey, serializeQueue, toFormData } from '@/lib/runde/pending-ratings'
import { withOfflineBuffer } from './offline-rating-action'

const CODE = '8GXBW5'
const TREE = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'
const target = { code: CODE, treeId: TREE, position: 3 }
const criteria = [{ id: 'a', name: 'Geruch' }]
const stored = () => JSON.parse(localStorage.getItem(pendingKey(CODE)) ?? '[]')
const redirectError = () => Object.assign(new Error('NEXT_REDIRECT'), { digest: 'NEXT_REDIRECT;push;/runde/8GXBW5/baum/4?saved=3;307;' })

let online = true
beforeEach(() => {
  localStorage.clear()
  online = true
  vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online)
})
afterEach(() => vi.restoreAllMocks())

const form = (stars = '4') =>
  toFormData([
    ['c_a', stars],
    ['praise', 'Schön'],
    ['beer', '2'],
  ])

it('saves online through the action as before', async () => {
  const action = vi.fn(async (): Promise<ActionState> => ({ message: 'Gib für jedes Kriterium Sterne.' }))
  const result = await withOfflineBuffer(action, target, criteria)(undefined, form())
  expect(result).toEqual({ message: 'Gib für jedes Kriterium Sterne.' })
  expect(action).toHaveBeenCalledTimes(1)
  expect(stored()).toEqual([])
})

it('keeps the rating on the phone when the browser is offline, without calling the server', async () => {
  online = false
  const action = vi.fn(async (): Promise<ActionState> => undefined)
  const kept = vi.fn()
  const result = await withOfflineBuffer(action, target, criteria, kept)(undefined, form())
  expect(result).toEqual({ ok: true })
  expect(action).not.toHaveBeenCalled()
  expect(kept).toHaveBeenCalledTimes(1)
  expect(stored()).toEqual([
    {
      treeId: TREE,
      position: 3,
      fields: [
        ['c_a', '4'],
        ['praise', 'Schön'],
        ['beer', '2'],
      ],
      savedAt: expect.any(Number),
    },
  ])
})

it('keeps the rating when the request fails for lack of network', async () => {
  const action = vi.fn(async (): Promise<ActionState> => {
    throw new TypeError('Failed to fetch')
  })
  expect(await withOfflineBuffer(action, target, criteria)(undefined, form())).toEqual({ ok: true })
  expect(stored()).toHaveLength(1)
})

it('replaces the kept rating of the same tree with the newer save', async () => {
  online = false
  const save = withOfflineBuffer(vi.fn(), target, criteria)
  await save(undefined, form('2'))
  await save(undefined, form('5'))
  expect(stored()).toHaveLength(1)
  expect(stored()[0].fields[0]).toEqual(['c_a', '5'])
})

it('does not keep a rating with missing stars – answers like the server instead', async () => {
  online = false
  const result = await withOfflineBuffer(vi.fn(), target, criteria)(undefined, form(''))
  expect(result).toEqual({ fieldErrors: { c_a: ['Bitte vergib Sterne.'] }, message: 'Bei Geruch fehlen noch Sterne.' })
  expect(stored()).toEqual([])
})

it('drops the kept rating of this tree once a save online went through, and lets the redirect happen', async () => {
  localStorage.setItem(
    pendingKey(CODE),
    serializeQueue([
      { treeId: TREE, position: 3, fields: [['c_a', '1']], savedAt: Date.now() },
      { treeId: OTHER, position: 4, fields: [['c_a', '1']], savedAt: Date.now() },
    ]),
  )
  const error = redirectError()
  const action = vi.fn(async (): Promise<ActionState> => {
    throw error
  })
  await expect(withOfflineBuffer(action, target, criteria)(undefined, form())).rejects.toBe(error)
  expect(stored().map((p: { treeId: string }) => p.treeId)).toEqual([OTHER])
})

it('passes other errors on and keeps what is queued', async () => {
  localStorage.setItem(pendingKey(CODE), serializeQueue([{ treeId: TREE, position: 3, fields: [], savedAt: Date.now() }]))
  const action = vi.fn(async (): Promise<ActionState> => {
    throw new Error('An unexpected response was received from the server.')
  })
  await expect(withOfflineBuffer(action, target, criteria)(undefined, form())).rejects.toThrow('unexpected response')
  expect(stored()).toHaveLength(1)
})

it('says so when the phone cannot keep it either', async () => {
  online = false
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('full', 'QuotaExceededError')
  })
  const result = await withOfflineBuffer(vi.fn(), target, criteria)(undefined, form())
  expect(result).toEqual({ message: 'Kein Netz, und dein Handy konnte die Bewertung nicht speichern. Versuch es gleich nochmal.' })
})
