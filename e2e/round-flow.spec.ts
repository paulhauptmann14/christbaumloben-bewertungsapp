import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { addTrees, createRound, joinAs, rateTrees, startRound, roundCode } from './helpers'

test('komplette Runde', async ({ page, newGuest }) => {
  // Host creates the round
  await page.goto('/')
  await page.getByRole('link', { name: 'Lob-Runde erstellen' }).click()
  await page.getByLabel('Name der Runde').fill('E2E Christbaumloben')
  await page.getByText('Einfach', { exact: true }).click()
  await page.getByLabel('Deine Organisator-PIN').fill('1234')
  await page.getByRole('button', { name: 'Lob-Runde erstellen' }).click()
  await page.waitForURL(/\/runde\/[2-9A-HJ-NP-Z]{6}\/admin$/)
  const code = roundCode(page)

  // Table view on its own device: only the code, no joining
  const table = await newGuest()
  await table.goto(`/runde/${code}/tisch`)
  await expect(table.getByText('Scanne den Code und mach mit.')).toBeVisible()
  await expect(table.getByRole('img', { name: /QR-Code/ })).toBeVisible()

  // Add trees
  await page.getByRole('link', { name: 'Bäume', exact: true }).click()
  for (const [name, description, species, height] of [
    ['Tannenglanz', 'Dicht gewachsen & duftend', 'nordmann', '220'],
    ['Sternenwald', '', '', ''],
  ]) {
    await page.getByLabel('Baumbesitzer', { exact: true }).fill(name)
    await page.getByLabel('Baumart').selectOption(species)
    await page.getByLabel('Höhe in cm').fill(height)
    await page.getByLabel('Beschreibung', { exact: true }).fill(description)
    await page.getByRole('button', { name: 'Baum hinzufügen' }).click()
    await expect(page.getByText(name, { exact: true })).toBeVisible()
  }
  // The host always sees species, height and description
  await expect(page.getByText('Dicht gewachsen & duftend')).toBeVisible()
  await expect(page.getByText('Nordmanntanne · 2,20 m')).toBeVisible()

  // Host rates along and starts right from their waiting page
  await page.getByRole('link', { name: 'Zur Runde' }).click()
  await page.getByLabel('Wie heißt du?').fill('Organisator')
  await page.getByRole('button', { name: 'Beitreten' }).click()
  await expect(page.getByText('Du bist Organisator. Starte die Runde, sobald alle da sind.')).toBeVisible()
  await page.getByRole('button', { name: 'Runde starten' }).click()
  await expect(page.getByRole('link', { name: /Baum #1/ }).first()).toBeVisible()
  await expect(page.getByRole('link', { name: 'Für Organisator' })).toBeVisible()

  // Two guests rate – the admin area asks them for the PIN
  const anna = await newGuest()
  await joinAs(anna, code, 'Anna')
  await expect(anna.getByText('Tannenglanz').first()).toBeVisible()
  await expect(anna.getByText(/Dicht gewachsen/).first()).toBeVisible()
  await anna.getByRole('link', { name: 'Für Organisator' }).click()
  await expect(anna.getByLabel('PIN')).toBeVisible()
  await expect(anna.getByRole('link', { name: 'Bäume', exact: true })).toHaveCount(0)
  await anna.goto(`/runde/${code}`)
  await rateTrees(anna, [5, 3], ['Duftet nach Wald, sehr frisch'])

  const ben = await newGuest()
  await joinAs(ben, code, 'Ben')
  await rateTrees(ben, [4, 2])

  // Live results with names
  await anna.goto(`/runde/${code}/ergebnis`)
  await expect(anna.getByText('4,5').first()).toBeVisible()
  await expect(anna.getByText('Tannenglanz').first()).toBeVisible()
  // Praise only at the end
  await table.reload()
  await expect(table.getByText('So weit sind wir')).toBeVisible()
  await expect(table.getByText('3 Gäste dabei')).toBeVisible()
  await expect(table.getByText('Anna')).toHaveCount(0)
  await expect(anna.getByText('Duftet nach Wald, sehr frisch')).toHaveCount(0)
  // The review only exists once the round is finished
  await expect(anna.getByText('Dein Rückblick')).toHaveCount(0)

  // Host goes from the guest view back to the admin area and finishes
  await page.getByRole('link', { name: 'Für Organisator' }).click()
  // While the round is running, deleting is locked – reordering still works (poured in another order)
  await page.getByRole('link', { name: 'Bäume', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Baum #1 löschen' })).toBeDisabled()
  await expect(page.getByText(/Umsortieren geht weiter, Löschen nur in der Vorbereitung/)).toBeVisible()
  await page.getByRole('button', { name: 'Baum #1 nach unten' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'Sternenwald' }).getByText('1', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Baum #1 nach unten' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'Tannenglanz' }).getByText('1', { exact: true })).toBeVisible()
  // … and can get back to their trees at any time during the round
  await page.getByRole('link', { name: 'Zur Runde' }).click()
  await expect(page.getByRole('link', { name: /Baum #1/ }).first()).toBeVisible()
  await page.getByRole('link', { name: 'Für Organisator' }).click()
  await page.getByRole('button', { name: 'Runde beenden', exact: true }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Beenden', exact: true }).click()
  await expect(page.getByText('Beendet', { exact: true }).first()).toBeVisible()
  await expect(anna.getByText('Tannenglanz').first()).toBeVisible({ timeout: 12_000 })
  // The review ships no per-guest data: neither participant IDs nor the viewer's ID in the raw HTML
  const finishedHtml = await (await anna.request.get(`/runde/${code}/ergebnis`)).text()
  expect(finishedHtml).not.toContain('participantId')
  expect(finishedHtml).not.toContain('viewerId')
  await expect(anna.getByText('Dicht gewachsen & duftend').first()).toBeVisible()
  // The table view reveals the podium on its own
  await expect(table.getByText('Schönster Baum')).toBeVisible({ timeout: 12_000 })
  await expect(table.getByText('Tannenglanz').first()).toBeVisible()
  // … and the praise, without names
  const praise = anna.getByRole('region', { name: 'Lob' })
  await expect(praise.getByText('„Duftet nach Wald, sehr frisch“')).toBeVisible()
  await expect(praise.getByText('Anna')).toHaveCount(0)
  await expect(anna.getByText('Endergebnis')).toBeVisible()
  // The review is folded: only the summary shows, a tap opens and closes it
  const review = anna.getByText('Dein Rückblick')
  await expect(review).toBeVisible()
  await expect(anna.getByText('Dein Favorit:')).not.toBeVisible()
  await review.click()
  await expect(anna.getByText('Dein Favorit:')).toBeVisible()
  await expect(anna.getByRole('row').filter({ hasText: 'Tannenglanz' })).toBeVisible()
  await review.click()
  await expect(anna.getByText('Dein Favorit:')).not.toBeVisible()
  // The host's results page in the admin area has no review
  await page.goto(`/runde/${code}/admin/results`)
  await expect(page.getByRole('region', { name: 'Lob' })).toBeVisible()
  await expect(page.getByText('Rückblick')).toHaveCount(0)
})

test('Gäste kommen auch per RSC-Anfrage nicht an die Admin-Daten', async ({ page, newGuest }) => {
  await createRound(page, 'E2E Geheim')

  // Record a real client navigation by the host (RSC request with router state)
  // – not one of Next's prefetches, which carry no data for anybody
  const captured = page.waitForRequest(
    (r) => r.headers()['rsc'] === '1' && !r.headers()['next-router-prefetch'] && r.url().includes('/admin/trees'),
  )
  await page.getByRole('link', { name: 'Bäume', exact: true }).click()
  const request = await captured
  await page.getByLabel('Baumbesitzer', { exact: true }).fill('Geheimbaum')
  await page.getByRole('button', { name: 'Baum hinzufügen' }).click()
  await expect(page.getByText('Geheimbaum', { exact: true })).toBeVisible()

  const replay = async (target: Page) =>
    (await target.request.get(request.url(), { headers: request.headers(), maxRedirects: 5 })).text()

  // Control: with the admin cookie the response contains the tree – so the test can detect a leak
  expect(await replay(page)).toContain('Geheimbaum')
  // A guest without the admin cookie only gets the login redirect, no tree data
  const guest = await newGuest()
  expect(await replay(guest)).not.toContain('Geheimbaum')
})

test('Organisator kommt vom Gäste-Gerät mit der PIN in die Verwaltung', async ({ page, newGuest }) => {
  const code = await createRound(page, 'E2E Zweitgerät')
  await addTrees(page, ['Tannenglanz'])
  await startRound(page)

  // The guest phone is in the middle of the round and knows the PIN
  const phone = await newGuest()
  await joinAs(phone, code, 'Paul')
  await phone.getByRole('link', { name: 'Für Organisator' }).click()
  await phone.waitForURL(/\/manage\?code=/)
  await expect(phone.getByLabel('Code', { exact: true })).toHaveValue(code)
  await phone.getByLabel('PIN').fill('9999')
  await phone.getByRole('button', { name: 'Weiter' }).click()
  await expect(phone.getByText('Die PIN stimmt nicht.')).toBeVisible()
  await phone.getByLabel('PIN').fill('1234')
  await phone.getByRole('button', { name: 'Weiter' }).click()
  await phone.waitForURL(new RegExp(`/runde/${code}/admin$`))
  await expect(phone.getByRole('link', { name: 'Bäume', exact: true })).toBeVisible()
})

/** Horizontal finger swipe on the tree heading, as touch pointer events. */
async function swipe(page: Page, fromX: number, toX: number) {
  const target = page.getByRole('heading', { level: 1 })
  const init = { pointerId: 7, pointerType: 'touch', isPrimary: true, clientY: 300 }
  await target.dispatchEvent('pointerdown', { ...init, clientX: fromX })
  for (let i = 1; i <= 6; i++) {
    await target.dispatchEvent('pointermove', { ...init, clientX: fromX + ((toX - fromX) * i) / 6 })
  }
  await target.dispatchEvent('pointerup', { ...init, clientX: toX })
}

test('Gäste wischen zwischen den Bäumen, ungespeicherte Sterne halten sie auf', async ({ page, newGuest }) => {
  const code = await createRound(page, 'E2E Wischen')
  await addTrees(page, ['Tannenglanz', 'Sternenwald'])
  await startRound(page)

  const guest = await newGuest()
  await joinAs(guest, code, 'Anna')
  await guest.goto(`/runde/${code}/baum/1`)
  await expect(guest.getByRole('heading', { name: 'Tannenglanz' })).toBeVisible()

  // Left: next tree – right: back again
  await swipe(guest, 320, 60)
  await guest.waitForURL(new RegExp(`/runde/${code}/baum/2`))
  await expect(guest.getByRole('heading', { name: 'Sternenwald' })).toBeVisible()
  await swipe(guest, 60, 320)
  await guest.waitForURL(new RegExp(`/runde/${code}/baum/1`))
  await expect(guest.getByRole('heading', { name: 'Tannenglanz' })).toBeVisible()

  // Unsaved stars: the swipe springs back and asks to save first
  await guest.getByRole('radio', { name: '4 von 5 Sternen' }).first().click()
  await swipe(guest, 320, 60)
  await expect(guest.getByText('Speichere erst – sonst zählen deine Sterne nicht.')).toBeVisible()
  await expect(guest.getByRole('heading', { name: 'Tannenglanz' })).toBeVisible()
  expect(guest.url()).toMatch(new RegExp(`/runde/${code}/baum/1`))
})

test('Organisator entfernt Teilnehmer und löscht die Runde', async ({ page, newGuest }) => {
  const code = await createRound(page, 'E2E Aufräumen')
  await addTrees(page, ['Sternenwald'])

  const guest = await newGuest()
  await guest.goto(`/runde/${code}`)
  await guest.getByLabel('Wie heißt du?').fill('Doppelt')
  await guest.getByRole('button', { name: 'Beitreten' }).click()
  await expect(guest.getByText('Hallo Doppelt')).toBeVisible()

  // Progress per guest and removal with confirmation
  await page.getByRole('link', { name: 'Teilnehmer', exact: true }).click()
  await expect(page.getByRole('img', { name: 'Baum #1: offen' })).toBeVisible()
  await page.getByRole('button', { name: 'Doppelt entfernen' }).click()
  await page.getByRole('button', { name: 'Entfernen', exact: true }).click()
  await expect(page.getByText('Noch niemand da.', { exact: false })).toBeVisible()
  await guest.reload()
  await expect(guest.getByLabel('Wie heißt du?')).toBeVisible()

  // Deleting only after typing the code
  await page.getByRole('link', { name: 'Allgemein', exact: true }).click()
  const deleteButton = page.getByRole('button', { name: 'Endgültig löschen' })
  await expect(deleteButton).toBeDisabled()
  await page.getByLabel(/Zur Bestätigung den Code/).fill(code.toLowerCase())
  await deleteButton.click()
  await page.waitForURL((url) => url.pathname === '/')
  await expect(page.getByText('Runde gelöscht.')).toBeVisible()
  await page.goto(`/runde/${code}`)
  await expect(page.getByRole('heading', { name: 'Runde nicht gefunden' })).toBeVisible()
})

test('Der Stern oben führt aus der Verwaltung zurück zur Startseite', async ({ page }) => {
  await createRound(page, 'E2E Kopfzeile')

  // One site header, the admin area is the page's main content
  await expect(page.getByRole('banner')).toHaveCount(1)
  await expect(page.getByRole('main')).toHaveCount(1)

  // Symbol only – the link is found by its accessible name
  const homeLink = page.getByRole('banner').getByRole('link', { name: 'Christbaumloben – zur Startseite' })
  await expect(homeLink).toHaveText('')
  await homeLink.click()
  await page.waitForURL((url) => url.pathname === '/')
  await expect(homeLink).toHaveAttribute('aria-current', 'page')
})

test('unbekannter Code zeigt die Fehlerseite', async ({ page }) => {
  await page.goto('/runde/222222')
  await expect(page.getByRole('heading', { name: 'Runde nicht gefunden' })).toBeVisible()
})

// Only talks to the server – one device is enough
test('Sicherheits-Header, robots.txt und App-Icons', async ({ request }, testInfo) => {
  test.skip(testInfo.project.name !== 'laptop')

  const home = await request.get('/')
  expect(home.headers()['x-content-type-options']).toBe('nosniff')
  expect(home.headers()['referrer-policy']).toBe('same-origin')
  expect(home.headers()['content-security-policy']).toBe("frame-ancestors 'none'")
  expect(home.headers()['x-robots-tag']).toBeUndefined()

  const round = await request.get('/runde/ZZZZZZ')
  expect(round.headers()['x-robots-tag']).toBe('noindex, nofollow')

  expect(await (await request.get('/robots.txt')).text()).toContain('Disallow: /')
  const manifest = await (await request.get('/manifest.webmanifest')).json()
  expect(manifest.name).toBe('Christbaumloben')
  for (const icon of manifest.icons) expect((await request.get(icon.src)).ok()).toBe(true)
  expect((await request.get('/apple-icon')).headers()['content-type']).toBe('image/png')
})

test('Beim Erstellen wird die Rechnung des Bewertungssystems erklärt', async ({ page }) => {
  await page.goto('/new')
  await page.getByText('Ausführlich', { exact: true }).click()
  // Folded away on /new – most hosts don't need the maths
  await expect(page.getByText(/Jedes Kriterium zählt gleich viel/)).toBeHidden()
  await page.getByText('So wird gerechnet').click()
  await expect(page.getByText(/Jedes Kriterium zählt gleich viel/)).toBeVisible()
  await expect(page.getByText('zählt gleich', { exact: true })).toHaveCount(7)
  await page.getByText('Einfach', { exact: true }).click()
  await expect(page.getByText(/Die Note sind deine Sterne/)).toBeVisible()
})
