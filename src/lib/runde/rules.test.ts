import { describe, expect, it } from 'vitest'
import {
  canAddPhoto,
  canAddTree,
  canDeletePhoto,
  canEditStructure,
  canJoin,
  canRate,
  canSetWeight,
  CRITERION_WEIGHTS,
  canSeeLiveResults,
  canSeePraise,
  canSeeResults,
  canTransition,
  hasPhotoRoom,
  PHOTO_LIMIT_HINT,
  photoCountLabel,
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
  const ready = { criteriaCount: 4 }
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
  it('starts without trees, but needs at least one criterion', () => {
    expect(canTransition('setup', 'active', { criteriaCount: 4 })).toEqual({ ok: true })
    expect(canTransition('setup', 'active', { criteriaCount: 0 })).toEqual({
      ok: false, reason: 'Leg zuerst mindestens ein Bewertungskriterium an.',
    })
    expect(canTransition('setup', 'active', { criteriaCount: 0 }).ok).toBe(false)
  })
})

describe('canAddTree', () => {
  it('allows new trees before and during the round, not after it', () => {
    expect(canAddTree('setup')).toBe(true)
    expect(canAddTree('active')).toBe(true)
    expect(canAddTree('finished')).toBe(false)
  })
})

describe('canEditStructure', () => {
  it('allows reordering, deleting and criteria changes only during setup', () => {
    expect(canEditStructure('setup')).toBe(true)
    expect(canEditStructure('active')).toBe(false)
    expect(canEditStructure('finished')).toBe(false)
  })
})

describe('canSeeLiveResults', () => {
  it('shows the ranking while running when live results are on', () => {
    expect(canSeeLiveResults({ status: 'active', liveResults: true })).toBe(true)
    expect(canSeeLiveResults({ status: 'setup', liveResults: true })).toBe(true)
  })

  it('hides it from guests until the end when live results are off', () => {
    expect(canSeeLiveResults({ status: 'setup', liveResults: false })).toBe(false)
    expect(canSeeLiveResults({ status: 'active', liveResults: false })).toBe(false)
  })

  it('shows it once finished, whatever the switch says', () => {
    expect(canSeeLiveResults({ status: 'finished', liveResults: false })).toBe(true)
    expect(canSeeLiveResults({ status: 'finished', liveResults: true })).toBe(true)
  })
})

describe('tree photos', () => {
  it('can be added before and during the round, not after it', () => {
    expect(canAddPhoto('setup')).toBe(true)
    expect(canAddPhoto('active')).toBe(true)
    expect(canAddPhoto('finished')).toBe(false)
  })

  it('stop at 3 per tree', () => {
    expect(hasPhotoRoom(0)).toBe(true)
    expect(hasPhotoRoom(2)).toBe(true)
    expect(hasPhotoRoom(3)).toBe(false)
    expect(hasPhotoRoom(4)).toBe(false)
    expect(PHOTO_LIMIT_HINT).toBe('Dieser Baum hat schon 3 Fotos.')
    expect(photoCountLabel(1)).toBe('1 von 3 Fotos')
    expect(photoCountLabel(3)).toBe('3 von 3 Fotos')
  })

  it('a guest deletes only their own, the organizer any', () => {
    const anna = { isAdmin: false, participantId: 'anna' }
    expect(canDeletePhoto(anna, 'anna')).toBe(true)
    expect(canDeletePhoto(anna, 'ben')).toBe(false)
    expect(canDeletePhoto(anna, null)).toBe(false)
    // Without a seat nobody owns anything – not even photos without an uploader
    expect(canDeletePhoto({ isAdmin: false, participantId: null }, null)).toBe(false)
    expect(canDeletePhoto({ isAdmin: true, participantId: null }, 'ben')).toBe(true)
    expect(canDeletePhoto({ isAdmin: true, participantId: 'anna' }, null)).toBe(true)
  })
})

describe('criterion weights', () => {
  it('offers 1×, 2× and 3×, 1× by default', () => {
    expect(CRITERION_WEIGHTS).toEqual([1, 2, 3])
  })

  it('can be changed until the round is finished', () => {
    expect(canSetWeight('setup')).toBe(true)
    expect(canSetWeight('active')).toBe(true)
    expect(canSetWeight('finished')).toBe(false)
  })
})
