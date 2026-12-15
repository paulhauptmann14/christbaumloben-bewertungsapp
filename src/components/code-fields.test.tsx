// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

vi.mock('@/app/actions', () => ({ goToRoundAction: vi.fn() }))
vi.mock('@/app/manage/actions', () => ({ manageLoginAction: vi.fn() }))

import { JoinByCodeForm } from './join-by-code-form'
import { ManageLoginForm } from './manage-login-form'

// A pasted or spoken code can carry spaces or hyphens ("7KX 92P"); the field must not cut them off
const MIN_LENGTH = 12
const maxLengthOf = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).maxLength

it('lets the join field hold a code with spaces or hyphens', () => {
  render(<JoinByCodeForm />)
  expect(maxLengthOf('Code vom Organisator')).toBeGreaterThanOrEqual(MIN_LENGTH)
})

it('lets the manage login field hold a code with spaces or hyphens', () => {
  render(<ManageLoginForm />)
  expect(maxLengthOf('Code')).toBeGreaterThanOrEqual(MIN_LENGTH)
})
