import { expect, it } from 'vitest'
import { RETENTION_DAYS } from '@/lib/runde/retention'
import { ADMIN_SESSION_DAYS, GUEST_SESSION_DAYS } from './session-lifetimes'

it('keeps hosts and guests signed in as long as their round exists', () => {
  expect(ADMIN_SESSION_DAYS).toBeGreaterThanOrEqual(RETENTION_DAYS)
  expect(GUEST_SESSION_DAYS).toBeGreaterThanOrEqual(RETENTION_DAYS)
})
