import path from 'node:path'
import { expect, test } from './fixtures'
import { addTrees, createRound, joinAs, rateTrees, startRound } from './helpers'

const PHOTO = path.join(__dirname, 'fixtures', 'baum.jpg')

test('Ergebnis: auch ab Platz 4 zeigt ein Vorschaubild das Foto, ein Tipp öffnet es groß', async ({ page, newGuest }) => {
  const code = await createRound(page, 'E2E Ergebnisfotos')
  await addTrees(page, ['Erster', 'Zweiter', 'Dritter', 'Vierter'])
  await startRound(page)

  const anna = await newGuest()
  await joinAs(anna, code, 'Anna')
  await anna.goto(`/runde/${code}/baum/4`)
  await anna.getByLabel('Foto auswählen').setInputFiles(PHOTO)
  // Storage now and then takes many seconds for a single request
  await expect(anna.getByText('1 von 3 Fotos')).toBeVisible({ timeout: 30_000 })
  await anna.goto(`/runde/${code}`)
  await rateTrees(anna, [5, 4, 3, 2])

  await page.getByRole('link', { name: 'Allgemein', exact: true }).click()
  await page.getByRole('button', { name: 'Runde beenden', exact: true }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Beenden', exact: true }).click()
  await expect(page.getByText('Beendet', { exact: true }).first()).toBeVisible()

  await anna.goto(`/runde/${code}/ergebnis`)
  const fourth = anna.getByRole('list', { name: 'Weitere Plätze' }).getByRole('listitem').filter({ hasText: 'Vierter' })
  const button = fourth.getByRole('button', { name: 'Vierter vergrößern' })
  await button.scrollIntoViewIfNeeded()
  await expect.poll(() => button.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
  await button.click()
  const lightbox = anna.getByRole('dialog', { name: 'Foto von Vierter' })
  await expect(lightbox).toBeVisible()
  await expect.poll(() => lightbox.getByRole('img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
  await lightbox.getByRole('button', { name: 'Schließen' }).click()
  await expect(lightbox).toHaveCount(0)
})
