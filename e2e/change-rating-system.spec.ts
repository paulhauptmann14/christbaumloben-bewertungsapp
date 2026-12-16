import { expect, test } from './fixtures'
import { addTrees, startRound, roundCode } from './helpers'

test('Bewertungssystem lässt sich in der Vorbereitung wechseln, danach nicht mehr', async ({ page }) => {
  // Create with "Einfach": a single criterion
  await page.goto('/new')
  await page.getByLabel('Name der Runde').fill('E2E System-Wechsel')
  await page.getByText('Einfach', { exact: true }).click()
  await page.getByLabel('Deine Organisator-PIN').fill('1234')
  await page.getByRole('button', { name: 'Lob-Runde erstellen' }).click()
  await page.waitForURL(/\/admin$/)
  expect(roundCode(page)).toMatch(/^[2-9A-HJ-NP-Z]{6}$/)

  await page.getByRole('link', { name: 'Bewertung', exact: true }).click()
  await expect(page.getByText('Bewertungssystem:')).toBeVisible()
  await expect(page.getByText('Gesamteindruck', { exact: true }).first()).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: 'Spitze' })).toHaveCount(0)

  // Switch to "Ausführlich": preview, confirm, new criteria show up
  await page.getByRole('button', { name: 'Ändern', exact: true }).click()
  await page.getByText('Ausführlich', { exact: true }).click()
  await expect(page.getByText(/Jedes Kriterium zählt gleich viel/)).toBeVisible()
  await page.getByRole('button', { name: 'System übernehmen' }).click()
  const dialog = page.getByRole('alertdialog')
  await expect(dialog.getByText('Deine Kriterien werden durch die des neuen Systems ersetzt.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Kriterien ersetzen' }).click()

  await expect(page.getByText('Bewertungssystem geändert.')).toBeVisible()
  await expect(page.getByRole('radio')).toHaveCount(0)
  for (const name of ['Nadeldichte', 'Beleuchtung', 'Baumschmuck', 'Form & Symmetrie', 'Geruch', 'Gestaltung Baumspitze']) {
    await expect(page.getByRole('listitem').filter({ hasText: name }).first()).toBeVisible()
  }
  // The two optional bonus criteria sit in their own section
  const bonus = page.getByRole('region', { name: 'Zusatzpunkte' })
  await expect(bonus.getByText('Zusätzliche Elemente (Krippe etc.)')).toBeVisible()
  await expect(bonus.getByText('USPs & Easter Eggs')).toBeVisible()
  await expect(page.getByText(/Ergebnis von 5/)).toBeVisible()
  await expect(page.getByText('Ausführlich', { exact: true })).toBeVisible()

  // Cancel closes the picker without changing anything
  await page.getByRole('button', { name: 'Ändern', exact: true }).click()
  await page.getByRole('button', { name: 'Abbrechen' }).click()
  await expect(page.getByRole('radio')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Ändern', exact: true })).toBeFocused()

  // Once the round runs, the system is shown but can't be changed
  await addTrees(page, ['Tannenglanz'])
  await startRound(page)
  await page.getByRole('link', { name: 'Bewertung', exact: true }).click()
  await expect(page.getByText('Bewertungssystem:')).toBeVisible()
  await expect(page.getByText('Ausführlich', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Ändern', exact: true })).toHaveCount(0)
})
