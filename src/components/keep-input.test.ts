import { expect, it, vi } from 'vitest'
import { keepInput, NOT_SENT } from './keep-input'

const form = () => {
  const fd = new FormData()
  fd.set('name', 'Familie Huber')
  fd.set('pin', '1234')
  return fd
}

it('gives the input back with a message when the request fails – but never the PIN', async () => {
  const action = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
  expect(await keepInput(action)(undefined, form())).toEqual({ message: NOT_SENT, values: { name: 'Familie Huber' } })
})

it('passes answers and the redirects of Next through', async () => {
  expect(await keepInput(async () => ({ ok: true }))(undefined, form())).toEqual({ ok: true })
  const redirect = Object.assign(new Error('NEXT_REDIRECT'), { digest: 'NEXT_REDIRECT;push;/x;307;' })
  await expect(keepInput(vi.fn().mockRejectedValue(redirect))(undefined, form())).rejects.toBe(redirect)
})
