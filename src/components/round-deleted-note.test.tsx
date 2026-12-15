// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

let search = ''
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(search) }))

import { RoundDeletedNote } from './round-deleted-note'

beforeEach(() => {
  search = ''
  window.history.replaceState(null, '', '/')
})

it('confirms the deletion once and cleans the address', () => {
  search = 'deleted=1'
  window.history.replaceState(null, '', '/?deleted=1')
  render(<RoundDeletedNote />)
  expect(screen.getByRole('status')).toHaveTextContent('Runde gelöscht.')
  expect(window.location.search).toBe('')
})

it('stays hidden without the parameter', () => {
  render(<RoundDeletedNote />)
  expect(screen.queryByText('Runde gelöscht.')).toBeNull()
})
