import { expect, test } from './fixtures'
import { addTrees, createRound, joinAs, rateAll, startRound } from './helpers'

test('Gäste sehen nach dem Speichern, dass es geklappt hat, und was danach kommt', async ({ page, newGuest }) => {
  const code = await createRound(page, 'E2E Gespeichert')
  await addTrees(page, ['Tannenglanz', 'Sternenwald'])
  await startRound(page)

  const guest = await newGuest()
  await joinAs(guest, code, 'Anna')
  await guest.goto(`/runde/${code}/baum/1`)
  await expect(guest.getByText('0 / 2 bewertet')).toBeVisible()

  await rateAll(guest, 4)
  await guest.getByRole('button', { name: 'Speichern & weiter' }).click()
  await expect(guest.getByRole('heading', { name: 'Sternenwald' })).toBeVisible()
  await expect(guest.getByRole('status').filter({ hasText: 'Baum #1 gespeichert.' })).toBeVisible()
  await expect(guest.getByText('1 / 2 bewertet')).toBeVisible()

  await rateAll(guest, 5)
  await guest.getByRole('button', { name: 'Speichern & fertig' }).click()
  await expect(guest.getByRole('status').filter({ hasText: 'Baum #2 gespeichert.' })).toBeVisible()
  await expect(guest.getByText('Alles bewertet. Das Ergebnis steht fest, wenn der Organisator beendet.')).toBeVisible()
})

test('Fehlende Sterne werden benannt, markiert und angesteuert', async ({ page, newGuest }) => {
  const code = await createRound(page, 'E2E Fehlt')
  await addTrees(page, ['Tannenglanz'])
  await startRound(page)

  const guest = await newGuest()
  await joinAs(guest, code, 'Anna')
  await guest.goto(`/runde/${code}/baum/1`)

  // Only the first row gets stars – the others are missing
  const groups = guest.getByRole('radiogroup')
  await groups.first().getByRole('radio', { name: '4 von 5 Sternen' }).click()
  await guest.getByRole('button', { name: 'Speichern & fertig' }).click()

  await expect(guest.getByText(/Bei .+ fehlen? noch Sterne\./)).toBeVisible()
  await expect(guest.getByText('fehlt', { exact: true }).first()).toBeVisible()
  // Focus lands on the first row that is still empty, not on the one already rated
  await expect(groups.nth(1).getByRole('radio').first()).toBeFocused()
})

test('Ungespeicherte Sterne: erst der Hinweis, beim zweiten Tippen geht es weiter', async ({ page, newGuest }) => {
  const code = await createRound(page, 'E2E Ringleiste')
  await addTrees(page, ['Tannenglanz', 'Sternenwald'])
  await startRound(page)

  const guest = await newGuest()
  await joinAs(guest, code, 'Anna')
  await guest.goto(`/runde/${code}/baum/1`)
  await guest.getByRole('radio', { name: '4 von 5 Sternen' }).first().click()

  // Ring strip on phones, tree list beside the page on laptops: either way a link to tree #2
  const toSecond = guest.getByRole('link', { name: /Sternenwald/ })
  await toSecond.click()
  await expect(guest.getByText('Speichere erst – sonst zählen deine Sterne nicht.')).toBeVisible()
  await expect(guest.getByRole('heading', { name: 'Tannenglanz' })).toBeVisible()
  expect(guest.url()).toMatch(new RegExp(`/runde/${code}/baum/1`))

  await toSecond.click()
  await guest.waitForURL(new RegExp(`/runde/${code}/baum/2`))
  await expect(guest.getByRole('heading', { name: 'Sternenwald' })).toBeVisible()
})

test('Gast, der mitten im Bewerten vom Ende überrascht wird, bekommt eine Erklärung', async ({ page, newGuest }) => {
  const code = await createRound(page, 'E2E Ende')
  await addTrees(page, ['Tannenglanz'])
  await startRound(page)

  const guest = await newGuest()
  await joinAs(guest, code, 'Anna')
  await guest.goto(`/runde/${code}/baum/1`)
  await rateAll(guest, 4)

  // The host ends the round while the guest is still on the tree page
  await page.getByRole('button', { name: /Runde beenden/ }).click()
  await page.getByRole('button', { name: /^Beenden/ }).click()
  await expect(page.getByText('Beendet', { exact: true }).first()).toBeVisible()

  await guest.getByRole('button', { name: 'Speichern & fertig' }).click()
  await guest.waitForURL(/\/ergebnis\?ended=1/)
  await expect(guest.getByText('Die Runde ist beendet – hier ist das Ergebnis.')).toBeVisible()
})

test('Angefangene Bewertung ist nach dem Neuladen noch da, zählt aber erst nach dem Speichern', async ({ page, newGuest }) => {
  const code = await createRound(page, 'E2E Entwurf')
  await addTrees(page, ['Kellerfichte', 'Gartentanne'])
  await startRound(page)
  const anna = await newGuest()
  await joinAs(anna, code, 'Anna')
  await anna.goto(`/runde/${code}/baum/1`)
  await rateAll(anna, 4)
  await anna.getByLabel('Dein Lob').fill('Toller Baum')
  await anna.reload()
  await expect(anna.getByText('Angefangene Bewertung wiederhergestellt – noch nicht gespeichert.')).toBeVisible()
  await expect(anna.getByLabel('Dein Lob')).toHaveValue('Toller Baum')
  await expect(anna.getByText('0 / 2 bewertet')).toBeVisible()

  await anna.getByRole('button', { name: 'Speichern & weiter' }).click()
  await expect(anna.getByText('1 / 2 bewertet')).toBeVisible()
  await anna.goto(`/runde/${code}/baum/1`)
  await expect(anna.getByLabel('Dein Lob')).toHaveValue('Toller Baum')
  await expect(anna.getByText(/Angefangene Bewertung/)).toBeHidden()
})
