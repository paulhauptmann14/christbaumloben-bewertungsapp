import { expect, test } from './fixtures'
import { addTrees, createRound, joinAs, rateAll, startRound } from './helpers'

const KEPT = 'Gespeichert auf deinem Handy – wird gesendet, sobald du wieder Netz hast.'

test('Bewertung ohne Netz: bleibt auf dem Handy, wird mit Netz gesendet – oder abgelehnt, wenn die Runde vorbei ist', async ({
  page,
  newGuest,
}) => {
  const code = await createRound(page, 'E2E Offline-Puffer')
  await addTrees(page, ['Kellerfichte', 'Gartentanne'])
  await startRound(page)

  const anna = await newGuest()
  await joinAs(anna, code, 'Anna')
  await anna.getByRole('link', { name: /Baum #1/ }).first().click()
  await expect(anna.getByRole('heading', { name: 'Baum #1' })).toBeVisible()

  // In the cellar: no network while saving – the rating stays on the phone, nothing counts as rated yet
  await rateAll(anna, 4)
  await anna.context().setOffline(true)
  await anna.getByRole('button', { name: 'Speichern & weiter' }).click()
  const status = anna.getByRole('status').filter({ hasText: KEPT })
  await expect(status).toBeVisible()
  await expect(status).toContainText('Wartet auf Netz.')
  await expect(anna.getByText('0 / 2 bewertet')).toBeVisible()
  await expect(anna).toHaveURL(new RegExp(`/runde/${code}/baum/1`))

  // Back upstairs: sent by itself, the tree counts as rated
  await anna.context().setOffline(false)
  await expect(anna.getByText('Bewertung von Baum #1 gesendet.')).toBeVisible({ timeout: 20_000 })
  await expect(anna.getByText(KEPT)).toBeHidden()
  await expect(anna.getByText('1 / 2 bewertet')).toBeVisible()

  // The second tree is kept offline, and meanwhile the host ends the round
  await anna.goto(`/runde/${code}/baum/2`)
  await rateAll(anna, 3)
  await anna.context().setOffline(true)
  await anna.getByRole('button', { name: 'Speichern & fertig' }).click()
  await expect(anna.getByText(KEPT)).toBeVisible()

  await page.getByRole('button', { name: 'Runde beenden', exact: true }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Beenden', exact: true }).click()
  await expect(page.getByText('Beendet', { exact: true }).first()).toBeVisible()

  // With network again the server refuses it – and the guest learns which tree and why
  await anna.context().setOffline(false)
  await expect(anna.getByText('Baum #2 konnte nicht gespeichert werden: Die Runde ist schon beendet.')).toBeVisible({
    timeout: 20_000,
  })
  await expect(anna.getByText(KEPT)).toBeHidden()
  expect(await anna.evaluate((c) => localStorage.getItem(`cb_pending_ratings:${c}`), code)).toBeNull()
})

test('Ohne Netz bleibt die Seite stehen, und eine wartende Bewertung ist nach dem Wiederkommen noch zu sehen', async ({
  page,
  newGuest,
}) => {
  const code = await createRound(page, 'E2E Funkloch')
  await addTrees(page, ['Dorfgemeinschaftshaus', 'Kellerfichte'])
  await startRound(page)
  const anna = await newGuest()
  await joinAs(anna, code, 'Anna')

  // The live page refreshes every 5 s. Next would leave for the browser's error page when that fails
  await anna.goto(`/runde/${code}/ergebnis`)
  const heading = anna.getByRole('heading', { level: 1 })
  await expect(heading).toBeVisible()
  await anna.context().setOffline(true)
  await anna.waitForTimeout(7_000)
  await expect(heading).toBeVisible()
  await anna.context().setOffline(false)

  await anna.goto(`/runde/${code}/baum/1`)
  // Long names wrap instead of running out of a 375 px screen
  expect(await anna.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0)
  await rateAll(anna, 4)
  // Something in between answers instead of the app, for saves and for the later sending
  await anna.route('**/runde/**', (route) =>
    route.request().method() === 'POST' ? route.fulfill({ status: 502, body: 'Bad gateway' }) : route.continue(),
  )
  await anna.getByRole('button', { name: 'Speichern & weiter' }).click()
  await expect(anna.getByText(KEPT)).toBeVisible()
  await anna.reload()
  await expect(anna.getByText(KEPT)).toBeVisible()
  await expect(anna.getByRole('radio', { name: /^4/, checked: true }).first()).toBeVisible()

  await anna.unroute('**/runde/**')
  // Instead of waiting for the next try
  await anna.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(anna.getByText('Bewertung von Baum #1 gesendet.')).toBeVisible({ timeout: 25_000 })
  await expect(anna.getByText('1 / 2 bewertet')).toBeVisible({ timeout: 15_000 })
})
