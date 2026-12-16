import path from 'node:path'
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { addTrees, createRound, joinAs, rateAll, serverActionDone, startRound } from './helpers'

const LOGO = path.join(__dirname, 'fixtures', 'logo.png')

/** The logo is decoration next to the visible round name (alt=""), so it is found by its Storage path. */
const logoImage = (page: Page) => page.locator('img[src*="/logo/"]')

async function expectLoadedLogo(page: Page) {
  await expect(logoImage(page)).toBeVisible()
  await expect.poll(() => logoImage(page).evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
}

test('Logo: hochladen, in der Runde und im Ergebnisbild sehen, wieder entfernen', async ({ page, newGuest }) => {
  const code = await createRound(page, 'E2E Logorunde')
  const imageUrl = `/runde/${code}/ergebnis/image`
  await page.getByRole('link', { name: 'Allgemein', exact: true }).click()

  // No logo yet: nothing to remove, nothing on the invitation
  await expect(page.getByRole('button', { name: 'Logo auswählen' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Entfernen' })).toHaveCount(0)
  const guest = await newGuest()
  await guest.goto(`/runde/${code}`)
  await expect(guest.getByRole('heading', { name: 'E2E Logorunde' })).toBeVisible()
  await expect(logoImage(guest)).toHaveCount(0)

  // Upload (allowed while preparing)
  await page.getByLabel('Logo (optional)').setInputFiles(LOGO)
  await expect(page.getByRole('img', { name: 'Vorschau des Logos' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Ändern' })).toBeVisible()
  // Still there after a reload: it came back from Storage
  await page.reload()
  await expect(page.getByRole('img', { name: 'Vorschau des Logos' })).toBeVisible()
  await expect.poll(() => page.getByRole('img', { name: 'Vorschau des Logos' }).evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)

  // Invitation
  await guest.reload()
  await expectLoadedLogo(guest)

  // Tree list while the round runs
  await addTrees(page, ['Tannenglanz'])
  await startRound(page)
  await joinAs(guest, code, 'Anna')
  await expectLoadedLogo(guest)

  // Table view
  await guest.goto(`/runde/${code}/tisch`)
  await expectLoadedLogo(guest)

  // Rate, finish: results page and share image
  await guest.goto(`/runde/${code}/baum/1`)
  await rateAll(guest, 4)
  await guest.getByRole('button', { name: 'Speichern & fertig' }).click()
  await expect(guest.getByText('1 von 1 bewertet')).toBeVisible()
  await page.goto(`/runde/${code}/admin`)
  await page.getByRole('button', { name: 'Runde beenden', exact: true }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Beenden', exact: true }).click()
  await expect(page.getByText('Beendet', { exact: true }).first()).toBeVisible()
  await guest.goto(`/runde/${code}/ergebnis`)
  await expectLoadedLogo(guest)

  const withLogo = await guest.request.get(imageUrl)
  expect(withLogo.status()).toBe(200)
  expect(withLogo.headers()['content-type']).toBe('image/png')
  const etagWithLogo = withLogo.headers()['etag']
  expect((await guest.request.get(imageUrl, { headers: { 'If-None-Match': etagWithLogo } })).status()).toBe(304)

  // Remove it (allowed after the end, too): gone everywhere, and the image has a new ETag
  await page.getByRole('link', { name: 'Allgemein', exact: true }).click()
  await page.getByRole('button', { name: 'Entfernen' }).click()
  await expect(page.getByRole('img', { name: 'Vorschau des Logos' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Logo auswählen' })).toBeVisible()
  await guest.reload()
  await expect(guest.getByRole('heading', { name: 'E2E Logorunde' })).toBeVisible()
  await expect(logoImage(guest)).toHaveCount(0)
  const withoutLogo = await guest.request.get(imageUrl)
  expect(withoutLogo.status()).toBe(200)
  expect(withoutLogo.headers()['etag']).not.toBe(etagWithLogo)
  const body = await withoutLogo.body()
  expect(body.length).not.toBe((await withLogo.body()).length)

  // A replacement upload works and shows up again
  const saved = serverActionDone(page)
  await page.getByLabel('Logo (optional)').setInputFiles(LOGO)
  await saved
  await expect(page.getByRole('img', { name: 'Vorschau des Logos' })).toBeVisible()
})
