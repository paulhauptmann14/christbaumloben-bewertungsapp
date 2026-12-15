import { expect, it } from 'vitest'
import { SITE_FRAME_CLASSES, siteFrame } from './site-frame'

it('uses the admin width in the whole admin area', () => {
  expect(siteFrame('/runde/8GXBW5/admin')).toBe('admin')
  expect(siteFrame('/runde/8GXBW5/admin/trees')).toBe('admin')
})

it('uses the wide width for the table view only', () => {
  expect(siteFrame('/runde/8GXBW5/tisch')).toBe('table')
  expect(siteFrame('/runde/8GXBW5/tisch/')).toBe('table')
})

it('gives the results page and the legal pages their narrower laptop column', () => {
  expect(siteFrame('/runde/8GXBW5/ergebnis')).toBe('results')
  expect(siteFrame('/impressum')).toBe('reading')
  expect(siteFrame('/datenschutz')).toBe('reading')
  // Narrower than the page frame on laptops, identical below
  expect(SITE_FRAME_CLASSES.results).toContain('lg:max-w-[960px]')
  expect(SITE_FRAME_CLASSES.reading).toContain('lg:max-w-[720px]')
})

it('uses the page width everywhere else', () => {
  for (const path of ['/', '/new', '/manage', '/runde/8GXBW5', '/runde/8GXBW5/baum/1']) {
    expect(siteFrame(path)).toBe('page')
  }
  // Only the segment right after the code counts
  expect(siteFrame('/runde/8GXBW5/baum/admin')).toBe('page')
})
