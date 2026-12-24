import path from 'node:path'
import { expect, test } from './fixtures'
import { joinAs, rateTrees, roundCode } from './helpers'

const PHOTO = path.join(__dirname, 'fixtures', 'baum.jpg')

test('Lob-Runde: Bäume mit Foto, zwei Gäste bewerten, Podest mit Sonderpreis und Lob, Runde löschen', async ({
  page,
  newGuest,
}) => {
  // Create the round with the default preset (Ausführlich): seven criteria plus two bonus ones, so special awards exist
  await page.goto('/new')
  await page.getByLabel('Name der Runde').fill('E2E Lob-Runde')
  await page.getByLabel('Deine Organisator-PIN').fill('1234')
  await page.getByRole('button', { name: 'Lob-Runde erstellen' }).click()
  await page.waitForURL(/\/runde\/[2-9A-HJ-NP-Z]{6}\/admin$/)
  const code = roundCode(page)

  // Two trees, the first one with a photo (downscaled in the browser, uploaded straight to Storage)
  await page.getByRole('link', { name: 'Bäume', exact: true }).click()
  await page.getByLabel('Baumbesitzer', { exact: true }).fill('Nordmann am Brunnen')
  await page.getByLabel('Foto').setInputFiles(PHOTO)
  await expect(page.getByRole('img', { name: 'Vorschau des Baumfotos' })).toBeVisible()
  await page.getByRole('button', { name: 'Baum hinzufügen' }).click()
  await expect(page.getByText('Nordmann am Brunnen', { exact: true })).toBeVisible()
  // The saved photo comes back as a signed URL and really loads
  const thumb = page.getByRole('listitem').filter({ hasText: 'Nordmann am Brunnen' }).locator('img')
  // alt is empty next to the visible name, so it has no img role; upload and confirm run after the tree is saved
  await expect(thumb).toBeVisible({ timeout: 15_000 })
  await expect.poll(() => thumb.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)

  await page.getByLabel('Baumbesitzer', { exact: true }).fill('Blaufichte vom Hof')
  await page.getByRole('button', { name: 'Baum hinzufügen' }).click()
  await expect(page.getByText('Blaufichte vom Hof', { exact: true })).toBeVisible()

  // Start
  await page.getByRole('link', { name: 'Allgemein', exact: true }).click()
  await page.getByRole('button', { name: 'Runde starten' }).click()
  await expect(page.getByRole('button', { name: /^Runde beenden/ })).toBeVisible()

  // Two guests on their own devices rate both trees, the first with praise
  const anna = await newGuest()
  await joinAs(anna, code, 'Anna')
  await rateTrees(anna, [5, 3], ['So ein schöner Wuchs!'])
  const ben = await newGuest()
  await joinAs(ben, code, 'Ben')
  await rateTrees(ben, [4, 2], ['Der Schmuck passt perfekt.'])

  // Finish
  await page.getByRole('button', { name: 'Runde beenden', exact: true }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Beenden', exact: true }).click()
  await expect(page.getByText('Beendet', { exact: true }).first()).toBeVisible()

  // Results for a guest: podium with the winner and its photo, a special award, the praise without names
  await anna.goto(`/runde/${code}/ergebnis`)
  const podium = anna.getByRole('region', { name: 'Schönster Baum' })
  await expect(podium).toBeVisible()
  await expect(podium.getByRole('listitem').first().getByText('Nordmann am Brunnen')).toBeVisible()
  const winnerPhoto = podium.getByRole('img', { name: 'Nordmann am Brunnen' })
  await expect(winnerPhoto).toBeVisible()
  await expect.poll(() => winnerPhoto.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)

  // A tap shows the photo uncropped on the whole screen; Escape (Android: back) closes it
  await podium.getByRole('button', { name: 'Nordmann am Brunnen vergrößern' }).click()
  const lightbox = anna.getByRole('dialog', { name: 'Foto von Nordmann am Brunnen' })
  await expect(lightbox).toBeVisible()
  await expect.poll(() => lightbox.getByRole('img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
  expect(await lightbox.boundingBox()).toMatchObject({ x: 0, y: 0, width: anna.viewportSize()!.width })
  await anna.keyboard.press('Escape')
  await expect(lightbox).toHaveCount(0)

  const awards = anna.getByRole('region', { name: 'Sonderpreise' })
  await expect(awards.getByText('Dichtestes Nadelkleid')).toBeVisible()
  await expect(awards.getByText('Nordmann am Brunnen').first()).toBeVisible()

  const praise = anna.getByRole('region', { name: 'Lob' })
  await expect(praise.getByText('„So ein schöner Wuchs!“')).toBeVisible()
  await expect(praise.getByText('„Der Schmuck passt perfekt.“')).toBeVisible()
  await expect(praise.getByText('Anna')).toHaveCount(0)

  // The certificate of the winner carries the photo, uncropped and loaded before anyone prints it
  await page.goto(`/runde/${code}/admin/results/certificates`)
  const certificate = page.getByRole('listitem', { name: '1. Platz: Nordmann am Brunnen' })
  const certificatePhoto = certificate.getByRole('img', { name: 'Baum von Nordmann am Brunnen' })
  await expect.poll(() => certificatePhoto.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
  await expect(page.getByRole('listitem', { name: '2. Platz: Blaufichte vom Hof' }).getByRole('img')).toHaveCount(0)
  await page.goto(`/runde/${code}/admin`)

  // Delete the round (code typed as confirmation); it is gone afterwards
  await page.getByRole('link', { name: 'Allgemein', exact: true }).click()
  await page.getByLabel(/Zur Bestätigung den Code/).fill(code)
  await page.getByRole('button', { name: 'Endgültig löschen' }).click()
  await page.waitForURL((url) => url.pathname === '/')
  await page.goto(`/runde/${code}`)
  await expect(page.getByRole('heading', { name: 'Runde nicht gefunden' })).toBeVisible()
})
