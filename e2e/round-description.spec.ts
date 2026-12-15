import { expect, test } from './fixtures'
import { serverActionDone, roundCode } from './helpers'

test('Beschreibung steht unter dem Namen, lässt sich ändern und wieder leeren', async ({ page, newGuest }) => {
  await page.goto('/new')
  await page.getByLabel('Name der Runde').fill('E2E Beschreibung')
  await page.getByLabel('Beschreibung').fill('Nordmanntannen vom Hof.\nBring gern Brot mit.')
  await page.getByLabel('Deine Organisator-PIN').fill('1234')
  await page.getByRole('button', { name: 'Lob-Runde erstellen' }).click()
  await page.waitForURL(/\/admin$/)
  const code = roundCode(page)
  await expect(page.getByText('Nordmanntannen vom Hof.')).toBeVisible()

  // The invitation shows it with its line break
  const guest = await newGuest()
  await guest.goto(`/runde/${code}`)
  const note = guest.getByText(/Nordmanntannen vom Hof\./)
  await expect(note).toHaveText('Nordmanntannen vom Hof.\nBring gern Brot mit.', { useInnerText: true })

  await page.getByRole('link', { name: 'Allgemein', exact: true }).click()
  const field = page.getByLabel('Beschreibung')
  await expect(field).toHaveValue('Nordmanntannen vom Hof.\nBring gern Brot mit.')
  await field.fill('Thema: Nordmanntanne')
  let saved = serverActionDone(page)
  await page.getByRole('button', { name: 'Speichern', exact: true }).click()
  await saved
  await expect(page.getByText('Gespeichert.', { exact: true })).toBeVisible()
  await guest.reload()
  await expect(guest.getByText('Thema: Nordmanntanne')).toBeVisible()

  // Empty → nothing is rendered under the name
  // The message from the first save is still there – wait for this save's answer before reloading
  await field.fill('')
  saved = serverActionDone(page)
  await page.getByRole('button', { name: 'Speichern', exact: true }).click()
  await saved
  await expect(page.getByText('Gespeichert.', { exact: true })).toBeVisible()
  await expect(page.getByText('Thema: Nordmanntanne')).toHaveCount(0)
  await guest.reload()
  await expect(guest.getByText('Thema: Nordmanntanne')).toHaveCount(0)
})
