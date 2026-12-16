import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { addTrees, joinAs, roundCode, startRound } from './helpers'

const MAIN = ['Nadeldichte', 'Beleuchtung', 'Baumschmuck', 'Form & Symmetrie', 'Größe im Verhältnis zum Raum', 'Geruch', 'Gestaltung Baumspitze']

/** Gives every main criterion 4 stars on the open tree page */
async function rateMain(page: Page) {
  for (const name of MAIN) {
    await page.getByRole('radiogroup', { name, exact: true }).getByRole('radio', { name: '4 von 5 Sternen' }).click()
  }
}

test('Ausführlich: Zusatzpunkte und Getränke, Ergebnis mit Aufschlüsselung und Zurechnungsfähigkeit', async ({ page, newGuest }) => {
  // Ausführlich is the preselected and recommended system
  await page.goto('/new')
  await expect(page.getByRole('radio', { name: /^Ausführlich.*Empfohlen/ })).toBeChecked()
  await page.getByLabel('Name der Runde').fill('E2E Ausführlich')
  await page.getByLabel('Deine Organisator-PIN').fill('1234')
  await page.getByRole('button', { name: 'Lob-Runde erstellen' }).click()
  await page.waitForURL(/\/admin$/)
  const code = roundCode(page)

  await addTrees(page, ['Familie Huber'])
  await startRound(page)

  // Anna: all main criteria, one bonus criterion with 5 stars, two beers
  const anna = await newGuest()
  await joinAs(anna, code, 'Anna')
  await anna.getByRole('link', { name: /Baum #1/ }).first().click()
  await expect(anna.getByRole('heading', { name: 'Baum #1' })).toBeVisible()
  await expect(anna.getByRole('heading', { name: 'Zusatzpunkte' })).toBeVisible()
  await expect(anna.getByRole('heading', { name: 'Getränke bisher' })).toBeVisible()
  await rateMain(anna)
  const extras = anna.getByRole('radiogroup', { name: 'Zusätzliche Elemente (Krippe etc.)' })
  await expect(extras).toHaveAccessibleDescription('keine')
  await extras.getByRole('radio', { name: '5 von 5 Sternen' }).click()
  await anna.getByRole('button', { name: 'Ein Bier mehr' }).click()
  await anna.getByRole('button', { name: 'Ein Bier mehr' }).click()
  await anna.getByLabel('Welches Bier?').fill('Augustiner Helles')
  await anna.getByLabel('Welcher Schnaps?').fill('Williams')
  await anna.getByRole('button', { name: 'Speichern & fertig' }).click()
  await expect(anna.getByText('1 von 1 bewertet')).toBeVisible()

  // Coming back shows the saved drinks
  await anna.getByRole('link', { name: /Baum #1/ }).first().click()
  await expect(anna.getByRole('group', { name: 'Bier' })).toContainText('2')
  await expect(anna.getByRole('group', { name: 'Schnaps' })).toContainText('–')
  await expect(anna.getByLabel('Welches Bier?')).toHaveValue('Augustiner Helles')
  await expect(anna.getByLabel('Welcher Schnaps?')).toHaveValue('Williams')

  // Ben: main criteria only – the empty bonus rows don't keep the rating from counting
  const ben = await newGuest()
  await joinAs(ben, code, 'Ben')
  await ben.getByRole('link', { name: /Baum #1/ }).first().click()
  await rateMain(ben)
  // Same beer in another spelling: shown once at the end
  await expect(ben.getByLabel('Welches Bier?')).toHaveValue('')
  await ben.getByLabel('Welches Bier?').fill('augustiner helles')
  await ben.getByRole('button', { name: 'Speichern & fertig' }).click()
  await expect(ben.getByText('1 von 1 bewertet')).toBeVisible()
  await expect(ben.getByRole('link', { name: /Baum #1.*bewertet/ }).first()).toBeVisible()

  // Finish
  await page.getByRole('button', { name: 'Runde beenden', exact: true }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Beenden', exact: true }).click()
  await expect(page.getByText('Beendet', { exact: true }).first()).toBeVisible()

  // Results: main 4,0 + mean bonus 0,25 (Anna 0,5, Ben 0) = 4,3 in total; drinks without names
  await anna.goto(`/runde/${code}/ergebnis`)
  const podium = anna.getByRole('list', { name: 'Podest' })
  await expect(podium.getByText('Familie Huber')).toBeVisible()
  await expect(podium.getByText('4,0 + 0,3 Zusatz')).toBeVisible()
  await expect(podium.getByText('2 Bewertungen')).toBeVisible()

  const drinks = anna.getByRole('region', { name: 'Zurechnungsfähigkeit' })
  await expect(drinks.getByText('Zusammen: 2 Bier · 0 Schnaps')).toBeVisible()
  await expect(drinks.getByText('Du: 2 Bier · 0 Schnaps')).toBeVisible()
  await expect(drinks).toContainText('Baum #1 · Familie Huber – im Schnitt 2,0 Bier')
  // Rating order is random (by rating id, so it doesn't reveal authors): either spelling may come first, but only one
  await expect(drinks).toContainText(/Bier: augustiner helles · Schnaps: Williams/i)
  await expect(drinks.getByText(/augustiner helles/i)).toHaveCount(1)
  await expect(drinks.getByText('Anna')).toHaveCount(0)
  await expect(drinks.getByText('Ben')).toHaveCount(0)
  // Ben didn't drink anything he told: no own line
  await ben.goto(`/runde/${code}/ergebnis`)
  await expect(ben.getByRole('region', { name: 'Zurechnungsfähigkeit' }).getByText(/^Du:/)).toHaveCount(0)
})
