import { expect, test } from './fixtures'
import { createRound, joinAs, rateAll, startRound } from './helpers'

const EMPTY = "Noch kein Baum eingetragen – sobald ihr beim ersten Baum seid, geht's los."

test('Bäume unterwegs: Runde ohne Bäume starten, Baum aus der Baumliste eintragen, bewerten, Gast sieht ihn live', async ({
  page,
  newGuest,
}) => {
  const code = await createRound(page, 'E2E Live')

  // Starting works without any tree; the host joins as a guest, too
  await startRound(page)
  await joinAs(page, code, 'Olli')
  await expect(page.getByText(EMPTY)).toBeVisible()

  // A second guest in their own browser sees the empty list, but no add button
  const anna = await newGuest()
  await joinAs(anna, code, 'Anna')
  await expect(anna.getByText(EMPTY)).toBeVisible()
  await expect(anna.getByRole('link', { name: 'Baum hinzufügen' })).toHaveCount(0)
  // Guests can't open the form either: the page leads to the organiser sign-in
  await anna.goto(`/runde/${code}/baum/neu`)
  await expect(anna).toHaveURL(/\/manage/)
  await anna.goto(`/runde/${code}`)

  // The host adds the first tree from the list and lands on its rating page
  await page.getByRole('link', { name: 'Baum hinzufügen' }).click()
  await page.waitForURL(/\/baum\/neu$/)
  await expect(page.getByRole('heading', { name: 'Baum #1 hinzufügen' })).toBeVisible()
  await page.getByLabel('Baumbesitzer', { exact: true }).fill('Live-Nordmann')
  await page.getByRole('button', { name: 'Baum hinzufügen' }).click()
  await page.waitForURL(/\/baum\/1(\?|$)/)
  await expect(page.getByRole('heading', { name: 'Baum #1: Live-Nordmann' })).toBeVisible()
  await rateAll(page, 4)
  await page.getByRole('button', { name: 'Speichern & fertig' }).click()
  await expect(page.getByText('1 von 1 bewertet')).toBeVisible()

  // The guest sees the new tree without reloading (the list refreshes itself every few seconds)
  await expect(anna.getByRole('link', { name: /Baum #1/ })).toBeVisible({ timeout: 15_000 })
  await expect(anna.getByText(EMPTY)).toHaveCount(0)

  // After the end: no more trees, no button
  await page.getByRole('link', { name: 'Für Organisator' }).first().click()
  await page.getByRole('button', { name: 'Runde beenden', exact: true }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Beenden', exact: true }).click()
  await expect(page.getByText('Beendet', { exact: true }).first()).toBeVisible()
  await page.goto(`/runde/${code}`)
  await expect(page).toHaveURL(/\/ergebnis$/)
  await expect(page.getByRole('link', { name: 'Baum hinzufügen' })).toHaveCount(0)
  await page.goto(`/runde/${code}/baum/neu`)
  await expect(page).toHaveURL(/\/ergebnis$/)
  await page.goto(`/runde/${code}/admin/trees`)
  await expect(page.getByText('Die Runde ist beendet. Neue Bäume gehen nicht mehr.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Baum hinzufügen' })).toHaveCount(0)
})
