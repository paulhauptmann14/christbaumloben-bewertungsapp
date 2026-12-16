import { expect, type Page } from '@playwright/test'

/** The round code from the current URL (/runde/<code>/…). */
export function roundCode(page: Page): string {
  return page.url().match(/\/runde\/([2-9A-HJ-NP-Z]{6})\//)![1]
}

/**
 * Creates a round with PIN 1234; ends on its admin page. Picks the rating system explicitly (default "Klassisch":
 * five plain star rows) – the app's own default is Ausführlich, which has bonus rows and drink counters.
 */
export async function createRound(page: Page, name: string, preset = 'Klassisch'): Promise<string> {
  await page.goto('/new')
  await page.getByLabel('Name der Runde').fill(name)
  await page.getByText(preset, { exact: true }).click()
  await page.getByLabel('Deine Organisator-PIN').fill('1234')
  await page.getByRole('button', { name: 'Lob-Runde erstellen' }).click()
  await page.waitForURL(/\/admin$/)
  return roundCode(page)
}

/** Adds trees with a name only, from anywhere in the admin area. */
export async function addTrees(page: Page, names: string[]) {
  await page.getByRole('link', { name: 'Bäume', exact: true }).click()
  for (const name of names) {
    await page.getByLabel('Baumbesitzer', { exact: true }).fill(name)
    await page.getByRole('button', { name: 'Baum hinzufügen' }).click()
    await expect(page.getByText(name, { exact: true })).toBeVisible()
  }
}

/** Starts the round from the admin area and waits until it runs – guests joining earlier land on the waiting page. */
export async function startRound(page: Page) {
  await page.getByRole('link', { name: 'Allgemein', exact: true }).click()
  await page.getByRole('button', { name: 'Runde starten' }).click()
  await expect(page.getByRole('button', { name: /^Runde beenden/ })).toBeVisible()
}

/** Resolves once the server action that the next click triggers has answered (its POST carries a Next-Action header). */
export function serverActionDone(page: Page) {
  return page.waitForResponse((r) => r.request().method() === 'POST' && 'next-action' in r.request().headers())
}

/** Sets the same number of stars in every criterion row of the open tree page. */
export async function rateAll(page: Page, stars: number) {
  const groups = page.getByRole('radiogroup')
  // count() does not wait – without this, a page still loading would get no stars at all
  await expect(groups.first()).toBeVisible()
  for (let g = 0; g < (await groups.count()); g++) {
    await groups.nth(g).getByRole('radio', { name: `${stars} von 5 Sternen` }).click()
  }
}

/** Joins a running round as a guest. */
export async function joinAs(page: Page, code: string, name: string) {
  await page.goto(`/runde/${code}`)
  await page.getByLabel('Wie heißt du?').fill(name)
  await page.getByRole('button', { name: 'Beitreten' }).click()
  await expect(page.getByText(/\d+ von \d+ bewertet/)).toBeVisible()
}

/** Rates the trees in order, from the guest's tree list. */
export async function rateTrees(page: Page, scores: number[], praise: string[] = []) {
  await page.getByRole('link', { name: /Baum #1/ }).first().click()
  for (const [i, stars] of scores.entries()) {
    await expect(page.getByRole('heading', { name: `Baum #${i + 1}` })).toBeVisible()
    await rateAll(page, stars)
    if (praise[i]) await page.getByLabel('Dein Lob').fill(praise[i])
    const isLast = i === scores.length - 1
    await page.getByRole('button', { name: isLast ? 'Speichern & fertig' : 'Speichern & weiter' }).click()
  }
  await expect(page.getByText(`${scores.length} von ${scores.length} bewertet`)).toBeVisible()
}
