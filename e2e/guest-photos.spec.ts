import path from 'node:path'
import { expect, test } from './fixtures'
import { addTrees, createRound, joinAs, startRound } from './helpers'
import type { Page } from '@playwright/test'

const PHOTO = path.join(__dirname, 'fixtures', 'baum.jpg')

/** Adds a photo on the open rating page and waits until the page shows the new count. */
async function addPhoto(page: Page, count: number) {
  await page.getByLabel('Foto auswählen').setInputFiles(PHOTO)
  await expect(page.getByText(`${count} von 3 Fotos`)).toBeVisible({ timeout: 15_000 })
}

/** Deletes the n-th photo of the open gallery after confirming. */
async function deletePhoto(page: Page, n: number) {
  await page.getByRole('button', { name: `Foto ${n} löschen` }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Löschen', exact: true }).click()
}

test('Gästefotos: bis zu 3 pro Baum, eigene löschen, Organisator löscht jedes, Titelfoto in der Liste', async ({
  page,
  newGuest,
}) => {
  const code = await createRound(page, 'E2E Gästefotos')
  await addTrees(page, ['Fotobaum'])
  await startRound(page)

  // Anna adds two photos on the rating page
  const anna = await newGuest()
  await joinAs(anna, code, 'Anna')
  await anna.goto(`/runde/${code}/baum/1`)
  await expect(anna.getByRole('heading', { name: 'Baum #1: Fotobaum' })).toBeVisible()
  await expect(anna.getByRole('button', { name: 'Foto hinzufügen' })).toBeVisible()
  await addPhoto(anna, 1)
  const first = anna.getByRole('img', { name: 'Fotobaum', exact: true })
  await expect.poll(() => first.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
  await addPhoto(anna, 2)

  // Ben adds the third one – then the button is gone for him
  const ben = await newGuest()
  await joinAs(ben, code, 'Ben')
  await ben.goto(`/runde/${code}/baum/1`)
  await expect(ben.getByText('2 von 3 Fotos')).toBeVisible()
  // Others' photos can't be deleted by him
  await expect(ben.getByRole('button', { name: /^Foto \d löschen$/ })).toHaveCount(0)
  await addPhoto(ben, 3)
  await expect(ben.getByRole('button', { name: 'Foto hinzufügen' })).toHaveCount(0)
  await expect(ben.getByRole('button', { name: 'Foto 3 löschen' })).toBeVisible()

  // A third guest sees all three, but no button and nothing to delete
  const carla = await newGuest()
  await joinAs(carla, code, 'Carla')
  await carla.goto(`/runde/${code}/baum/1`)
  await expect(carla.getByText('3 von 3 Fotos')).toBeVisible()
  await expect(carla.getByRole('region', { name: 'Fotos von Fotobaum' }).getByRole('img')).toHaveCount(3)
  await expect(carla.getByRole('button', { name: 'Foto hinzufügen' })).toHaveCount(0)
  await expect(carla.getByRole('button', { name: /^Foto \d löschen$/ })).toHaveCount(0)

  // Neither has the host in Verwaltung › Bäume – but he may delete every photo
  await page.getByRole('link', { name: 'Bäume', exact: true }).click()
  await page.getByRole('button', { name: 'Baum #1 bearbeiten' }).click()
  await expect(page.getByRole('region', { name: 'Fotos von Fotobaum' }).getByRole('img')).toHaveCount(3)
  await expect(page.getByRole('button', { name: 'Foto hinzufügen' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Foto \d löschen$/ })).toHaveCount(3)

  // Anna deletes her second photo (Ben's is the third): the button comes back
  await anna.reload()
  await expect(anna.getByText('3 von 3 Fotos')).toBeVisible()
  await expect(anna.getByRole('button', { name: 'Foto 3 löschen' })).toHaveCount(0)
  await deletePhoto(anna, 2)
  await expect(anna.getByText('2 von 3 Fotos')).toBeVisible({ timeout: 15_000 })
  await expect(anna.getByRole('button', { name: 'Foto hinzufügen' })).toBeVisible()

  // The host deletes Ben's photo (now the second)
  await page.reload()
  await page.getByRole('button', { name: 'Baum #1 bearbeiten' }).click()
  await expect(page.getByRole('button', { name: /^Foto \d löschen$/ })).toHaveCount(2)
  await deletePhoto(page, 2)
  await expect(page.getByRole('button', { name: /^Foto \d löschen$/ })).toHaveCount(1, { timeout: 15_000 })
  await ben.reload()
  await expect(ben.getByText('1 von 3 Fotos')).toBeVisible()
  await expect(ben.getByRole('button', { name: /^Foto \d löschen$/ })).toHaveCount(0)
  await expect(ben.getByRole('button', { name: 'Foto hinzufügen' })).toBeVisible()

  // Anna's remaining photo is the title photo in the tree list
  await carla.goto(`/runde/${code}`)
  const thumb = carla.getByRole('link', { name: /Baum #1/ }).first().locator('img')
  await expect(thumb).toBeVisible()
  await expect.poll(() => thumb.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
})
