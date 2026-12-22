import { expect, test } from './fixtures'
import { addTrees, createRound, joinAs, startRound } from './helpers'

test('PIN ist beim Erstellen sichtbar, danach sagt „Teilen“, was als Nächstes kommt', async ({ page }) => {
  await page.goto('/new')
  const pin = page.getByLabel('Deine Organisator-PIN')
  await expect(pin).toHaveAttribute('type', 'text')
  await expect(pin).toHaveAccessibleDescription(/sie lässt sich nicht zurücksetzen/)
  await expect(page.getByRole('radio', { name: /^Ausführlich.*Empfohlen/ })).toBeChecked()

  await page.getByLabel('Name der Runde').fill('E2E Orientierung')
  await pin.fill('1234')
  await page.getByRole('button', { name: 'Lob-Runde erstellen' }).click()
  await page.waitForURL(/\/admin$/)

  await expect(page.getByText(/Merk dir den Code .* und deine PIN/)).toBeVisible()
  await expect(page.getByText(/Bäume kannst du vorher eintragen oder unterwegs, direkt aus der Baumliste\./)).toBeVisible()
  await page.getByRole('link', { name: 'Jetzt Bäume eintragen' }).click()
  await page.waitForURL(/\/admin\/trees$/)
  await addTrees(page, ['Tannenglanz'])
  await page.getByRole('link', { name: 'Teilen', exact: true }).click()
  await expect(page.getByText('Wenn alle da sind: Runde starten.')).toBeVisible()
})

test('alle Admin-Tabs sind bei 375 px sichtbar, ohne seitlich zu scrollen', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await createRound(page, 'E2E Tabs')
  const nav = page.getByRole('navigation', { name: 'Verwaltung' })
  for (const tab of ['Teilen', 'Allgemein', 'Bäume', 'Bewertung', 'Teilnehmer', 'Ergebnisse']) {
    await expect(nav.getByRole('link', { name: tab, exact: true })).toBeInViewport({ ratio: 1 })
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
})

test('„Zurück in Vorbereitung“ fragt nach und Beenden nennt offene Gäste', async ({ page, newGuest }) => {
  const code = await createRound(page, 'E2E Anhalten')
  await addTrees(page, ['Tannenglanz'])
  await startRound(page)

  // A guest joins but hasn't rated yet
  const guest = await newGuest()
  await joinAs(guest, code, 'Anna')
  await page.reload()

  await page.getByRole('button', { name: 'Runde beenden', exact: true }).click()
  const finish = page.getByRole('alertdialog')
  await expect(finish.getByText(/1 Gast ist noch nicht fertig\./)).toBeVisible()
  await finish.getByRole('button', { name: 'Abbrechen' }).click()

  await page.getByRole('button', { name: 'Zurück in Vorbereitung' }).click()
  const dialog = page.getByRole('alertdialog')
  await expect(dialog.getByText('Deine Gäste können so lange nicht bewerten. Bisherige Bewertungen bleiben.')).toBeVisible()
  // Cancelling keeps the round running
  await dialog.getByRole('button', { name: 'Abbrechen' }).click()
  await expect(page.getByRole('button', { name: 'Runde beenden', exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Zurück in Vorbereitung' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Zurück in Vorbereitung' }).click()
  await expect(page.getByRole('button', { name: 'Runde starten' })).toBeVisible()
})

test('Abmelden beendet die Verwaltung auf diesem Gerät, die PIN öffnet sie wieder', async ({ page }) => {
  const code = await createRound(page, 'E2E Abmelden')
  await page.getByRole('link', { name: 'Allgemein', exact: true }).click()
  await page.getByRole('button', { name: 'Von diesem Gerät abmelden' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Abmelden' }).click()

  await page.waitForURL(/\/manage\?code=/)
  await expect(page.getByText('Du bist auf diesem Gerät abgemeldet.')).toBeVisible()
  await expect(page.getByLabel('Code', { exact: true })).toHaveValue(code)

  // Neither the browser's back button nor the address leads back in
  await page.goBack()
  await expect(page.getByLabel('PIN')).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Verwaltung' })).toHaveCount(0)
  await page.goto(`/runde/${code}/admin/trees`)
  await page.waitForURL(/\/manage\?code=/)

  await page.getByLabel('PIN').fill('1234')
  await page.getByRole('button', { name: 'Weiter' }).click()
  await page.waitForURL(new RegExp(`/runde/${code}/admin$`))
  await expect(page.getByRole('navigation', { name: 'Verwaltung' })).toBeVisible()
})
