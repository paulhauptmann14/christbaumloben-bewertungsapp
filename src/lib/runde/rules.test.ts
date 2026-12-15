import { describe, expect, it } from 'vitest'
import {
  canEditStructure,
  canJoin,
  canRate,
  canSeePraise,
  canSeeResults,
  canTransition,
  statusHint,
} from './rules'

it('explains each status to the host', () => {
  expect(statusHint('setup')).toMatch(/noch nicht bewerten/)
  expect(statusHint('active')).toMatch(/live/)
  expect(statusHint('finished')).toMatch(/gesperrt/)
})

describe('participant permissions', () => {
  it('lets guests join until the round is finished', () => {
    expect(canJoin('setup')).toBe(true)
    expect(canJoin('active')).toBe(true)
    expect(canJoin('finished')).toBe(false)
  })
  it('only allows rating while active', () => {
    expect(canRate('setup')).toBe(false)
    expect(canRate('active')).toBe(true)
    expect(canRate('finished')).toBe(false)
  })
  it('shows results to guests once started, to admins always', () => {
    expect(canSeeResults('setup', false)).toBe(false)
    expect(canSeeResults('active', false)).toBe(true)
    expect(canSeeResults('finished', false)).toBe(true)
    expect(canSeeResults('setup', true)).toBe(true)
  })
})

describe('canSeePraise', () => {
  it('shows praise to everyone only after the round is finished', () => {
    expect(canSeePraise('setup')).toBe(false)
    expect(canSeePraise('active')).toBe(false)
    expect(canSeePraise('finished')).toBe(true)
  })
})

describe('canTransition', () => {
  const ready = { treeCount: 2, criteriaCount: 4 }
  it('allows the forward and backward steps', () => {
    expect(canTransition('setup', 'active', ready)).toEqual({ ok: true })
    expect(canTransition('active', 'finished', ready)).toEqual({ ok: true })
    expect(canTransition('active', 'setup', ready)).toEqual({ ok: true })
    expect(canTransition('finished', 'active', ready)).toEqual({ ok: true })
  })
  it('rejects skipping steps', () => {
    expect(canTransition('setup', 'finished', ready).ok).toBe(false)
    expect(canTransition('finished', 'setup', ready).ok).toBe(false)
  })
  it('requires trees and criteria to start', () => {
    expect(canTransition('setup', 'active', { treeCount: 0, criteriaCount: 4 })).toEqual({
      ok: false, reason: 'Füg zuerst mindestens einen Baum hinzu.',
    })
    expect(canTransition('setup', 'active', { treeCount: 1, criteriaCount: 0 })).toEqual({
      ok: false, reason: 'Leg zuerst mindestens ein Bewertungskriterium an.',
    })
  })
})

describe('canEditStructure', () => {
  it('allows reordering, deleting and criteria changes only during setup', () => {
    expect(canEditStructure('setup')).toBe(true)
    expect(canEditStructure('active')).toBe(false)
    expect(canEditStructure('finished')).toBe(false)
  })
})
