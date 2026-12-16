import { expect, test } from './fixtures'
import { addTrees, createRound, joinAs, rateAll, startRound } from './helpers'

test('Live-Ergebnisse aus: Gast sieht bis zum Ende nur den Hinweis, danach das Podest', async ({ page, newGuest }) => {
  const code = await createRound(page, 'E2E Live-Ergebnisse')
  await addTrees(page, ['Nordmann am Brunnen'])
  await startRound(page)

  // Host switches live results off (Verwaltung › Allgemein) – the switch saves at once
  const toggle = page.getByRole('switch', { name: 'Live-Ergebnisse für Gäste' })
  await expect(toggle).toHaveAttribute('aria-checked', 'true')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-checked', 'false')
  await expect(page.getByText('Gespeichert.')).toBeVisible()

  const anna = await newGuest()
  await joinAs(anna, code, 'Anna')
  await anna.getByRole('link', { name: /Baum #1/ }).click()
  await rateAll(anna, 5)
  await anna.getByRole('button', { name: 'Speichern & fertig' }).click()
  await anna.goto(`/runde/${code}/ergebnis`)
  await expect(anna.getByText('Das Ergebnis gibt es am Ende.')).toBeVisible()
  await expect(anna.getByRole('region', { name: 'Schönster Baum' })).toHaveCount(0)

  // The host still sees the live ranking in the admin results tab
  await page.goto(`/runde/${code}/admin/results`)
  await expect(page.getByText('Nordmann am Brunnen').first()).toBeVisible()

  // After the end the guest's page flips by itself
  await page.goto(`/runde/${code}/admin`)
  await page.getByRole('link', { name: 'Allgemein', exact: true }).click()
  await page.getByRole('button', { name: 'Runde beenden', exact: true }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Beenden', exact: true }).click()
  await expect(page.getByText('Beendet', { exact: true }).first()).toBeVisible()
  await expect(anna.getByRole('region', { name: 'Schönster Baum' })).toBeVisible({ timeout: 15_000 })
  await expect(anna.getByText('Das Ergebnis gibt es am Ende.')).toHaveCount(0)
})
