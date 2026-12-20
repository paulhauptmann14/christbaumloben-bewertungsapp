import { expect, test } from './fixtures'
import { addTrees, createRound, serverActionDone, startRound } from './helpers'

test('Gewichte: während der Runde einstellen, „So wird gerechnet“ zeigt die Anteile, am Ende fest', async ({ page }) => {
  const code = await createRound(page, 'E2E Gewichte')
  await addTrees(page, ['Familie Huber'])
  await startRound(page)

  await page.goto(`/runde/${code}/admin/criteria`)
  const scoring = page.getByRole('region', { name: 'So wird gerechnet' })
  await expect(scoring.getByText('zählt gleich').first()).toBeVisible()
  const weight = page.getByRole('combobox', { name: 'Gewicht von Wuchs & Form' })
  await expect(weight).toHaveValue('1')

  // 2× of five criteria: 2 of 6 parts = 33 %, the others 17 %
  const saved = serverActionDone(page)
  await weight.selectOption('2')
  await saved
  await expect(scoring.getByText('33 %')).toBeVisible()
  await expect(scoring.getByText('17 %')).toHaveCount(4)
  await page.reload()
  await expect(page.getByRole('combobox', { name: 'Gewicht von Wuchs & Form' })).toHaveValue('2')

  // Once finished the weights are fixed
  await page.goto(`/runde/${code}/admin`)
  await page.getByRole('button', { name: 'Runde beenden', exact: true }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Beenden', exact: true }).click()
  await expect(page.getByText('Beendet', { exact: true }).first()).toBeVisible()
  await page.goto(`/runde/${code}/admin/criteria`)
  await expect(page.getByRole('combobox', { name: 'Gewicht von Wuchs & Form' })).toBeDisabled()
})
