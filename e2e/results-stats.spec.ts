import { readFile } from 'node:fs/promises'
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { addTrees, createRound, joinAs, rateAll, rateTrees, startRound } from './helpers'

/** Rates the trees in order with the given stars, tapping "Ein Bier mehr" before saving (beer counts are cumulative). */
async function rateWithBeer(page: Page, rounds: { stars: number; beers: number }[]) {
  await page.getByRole('link', { name: /Baum #1/ }).first().click()
  for (const [i, { stars, beers }] of rounds.entries()) {
    await expect(page.getByRole('heading', { name: `Baum #${i + 1}` })).toBeVisible()
    await rateAll(page, stars)
    for (let b = 0; b < beers; b++) await page.getByRole('button', { name: 'Ein Bier mehr' }).click()
    const isLast = i === rounds.length - 1
    await page.getByRole('button', { name: isLast ? 'Speichern & fertig' : 'Speichern & weiter' }).click()
  }
  await expect(page.getByText(`${rounds.length} von ${rounds.length} bewertet`)).toBeVisible()
}

test('Statistiken am Ende: Juror-Titel mit Namen, Diagramme, Steckbrief, CSV und Druckansicht', async ({ page, newGuest }) => {
  const code = await createRound(page, 'E2E Statistik')
  await addTrees(page, ['Familie Huber', 'Omas Baum'])
  await startRound(page)

  // Anna is generous and drinks two beers; the join form tells her that statistics show names
  const anna = await newGuest()
  await anna.goto(`/runde/${code}`)
  await expect(anna.getByText('Am Ende gibt es Statistiken – auch mit Namen.')).toBeVisible()
  await joinAs(anna, code, 'Anna')
  await rateWithBeer(anna, [
    { stars: 4, beers: 1 },
    { stars: 5, beers: 1 },
  ])

  // Ben is strict and drinks nothing
  const ben = await newGuest()
  await joinAs(ben, code, 'Ben')
  await rateTrees(ben, [2, 1])

  // Cleo is closest to what the others give
  const cleo = await newGuest()
  await joinAs(cleo, code, 'Cleo')
  await rateTrees(cleo, [4, 4])

  // Finish
  await page.getByRole('link', { name: 'Allgemein', exact: true }).click()
  await page.getByRole('button', { name: 'Runde beenden', exact: true }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Beenden', exact: true }).click()
  await expect(page.getByText('Beendet', { exact: true }).first()).toBeVisible()

  // Results: titles with names, and the charts with their text summaries
  await anna.goto(`/runde/${code}/ergebnis`)
  const stats = anna.getByRole('region', { name: 'Zahlen & Diagramme' })
  await expect(stats).toBeVisible()
  const titles = stats.getByRole('list', { name: 'Titel des Abends' })
  await expect(titles.getByRole('listitem').filter({ hasText: 'Strengster Juror' })).toContainText('Ben')
  await expect(titles.getByRole('listitem').filter({ hasText: 'Großzügigster Juror' })).toContainText('Anna')
  await expect(titles.getByRole('listitem').filter({ hasText: 'Treffsicherster Juror' })).toContainText('Cleo')
  await expect(titles.getByRole('listitem').filter({ hasText: 'Eigenwilligster Juror' })).toContainText('Ben')
  await expect(titles.getByRole('listitem').filter({ hasText: 'Durstigster Gast' })).toContainText('Anna')
  await expect(stats.getByRole('img', { name: /^Verteilung aller Sterne/ })).toBeVisible()
  await expect(stats.getByRole('img', { name: /^Durchschnitt je Kriterium/ })).toBeVisible()
  await expect(stats.getByRole('img', { name: /^Getränke zusammen/ })).toBeVisible()
  // The charts themselves load in the browser, once they come near the screen
  await stats.getByRole('img', { name: /^Verteilung aller Sterne/ }).scrollIntoViewIfNeeded()
  await expect(stats.locator('[data-slot="chart"]').first()).toBeVisible()

  // Steckbrief: a button per tree, and the image behind it is a PNG
  await expect(anna.getByRole('button', { name: /^Steckbrief teilen – Familie Huber/ })).toBeVisible()
  const card = await anna.request.get(`/runde/${code}/ergebnis/baum/1/image`)
  expect(card.status()).toBe(200)
  expect(card.headers()['content-type']).toBe('image/png')

  // Organizer: CSV download with a header row and a row per tree
  await page.goto(`/runde/${code}/admin/results`)
  const downloading = page.waitForEvent('download')
  await page.getByRole('link', { name: 'CSV-Tabelle' }).click()
  const download = await downloading
  expect(download.suggestedFilename()).toBe('e2e-statistik-ergebnis.csv')
  const csv = (await readFile((await download.path())!, 'utf8')).replace(/^\uFEFF/, '').split('\r\n')
  expect(csv[0]).toMatch(/^Platz;Baum #;Baumbesitzer;Note;Zusatz;Bewertungen;Ø /)
  expect(csv.find((row) => row.includes(';Familie Huber;'))).toMatch(/^\d;1;Familie Huber;\d,\d\d;;3;/)
  expect(csv.join('\n')).not.toContain('Anna')

  // Print view: whole ranking, the statistics as text, and the print button
  await page.getByRole('link', { name: 'Druckansicht' }).click()
  await expect(page.getByRole('heading', { name: 'Rangliste' })).toBeVisible()
  await expect(page.getByRole('table')).toContainText('Omas Baum')
  await expect(page.getByRole('region', { name: 'Zahlen' })).toContainText('Strengster Juror: Ben')
  await expect(page.getByRole('button', { name: 'Drucken / Als PDF sichern' })).toBeVisible()
})
