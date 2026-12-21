import { readFile } from 'node:fs/promises'
import { unzipSync } from 'fflate'
import { expect, test } from './fixtures'
import { addTrees, createRound, joinAs, rateAll, rateTrees, serverActionDone, startRound } from './helpers'

test('Eigener Baum: Gast bewertet ihn nicht und war am Ende trotzdem bei allen Bäumen; Urkunden, Excel und Fotos', async ({ page, newGuest }) => {
  const code = await createRound(page, 'E2E Eigener Baum')
  await addTrees(page, ['Familie Huber', 'Omas Baum'])
  await startRound(page)

  // Anna already rated her own tree with five stars, then marks it
  const anna = await newGuest()
  await joinAs(anna, code, 'Anna')
  await anna.getByRole('link', { name: /Baum #1/ }).first().click()
  await rateAll(anna, 5)
  await anna.getByRole('button', { name: 'Speichern & weiter' }).click()
  await expect(anna.getByRole('heading', { name: 'Baum #2' })).toBeVisible()
  await anna.goto(`/runde/${code}/baum/1`)
  await anna.getByRole('button', { name: 'Das ist mein Baum' }).click()
  await expect(anna.getByRole('heading', { name: 'Das ist dein Baum' })).toBeVisible()
  await expect(anna.getByText('Deine Sterne von vorhin zählen nicht mit.')).toBeVisible()
  await expect(anna.getByRole('radiogroup')).toHaveCount(0)

  // Back and forth: the rating form returns with the stars, then she marks it again
  let done = serverActionDone(anna)
  await anna.getByRole('button', { name: 'Doch nicht mein Baum' }).click()
  await done
  await expect(anna.getByRole('radio', { name: '5 von 5 Sternen' }).first()).toBeChecked()
  done = serverActionDone(anna)
  await anna.getByRole('button', { name: 'Das ist mein Baum' }).click()
  await done

  // The other tree doesn't offer the button any more; after rating it she is done
  await anna.getByRole('link', { name: 'Weiter mit Omas Baum' }).click()
  await expect(anna.getByRole('heading', { name: 'Baum #2' })).toBeVisible()
  await expect(anna.getByRole('button', { name: 'Das ist mein Baum' })).toHaveCount(0)
  await rateAll(anna, 3)
  await anna.getByRole('button', { name: 'Speichern & fertig' }).click()
  await expect(anna.getByText('2 von 2 besucht')).toBeVisible()
  await expect(anna.getByText('Du warst bei allen Bäumen.')).toBeVisible()

  const ben = await newGuest()
  await joinAs(ben, code, 'Ben')
  await rateTrees(ben, [2, 4])

  // Nobody is unfinished: the finish dialog doesn't count Anna's own tree as missing
  await page.goto(`/runde/${code}/admin/participants`)
  await expect(page.getByText('2 / 2')).toHaveCount(2)
  await page.getByRole('link', { name: 'Allgemein', exact: true }).click()
  await page.getByRole('button', { name: 'Runde beenden', exact: true }).click()
  await expect(page.getByRole('alertdialog')).not.toContainText('noch nicht fertig')
  await page.getByRole('alertdialog').getByRole('button', { name: 'Beenden', exact: true }).click()
  await expect(page.getByText('Beendet', { exact: true }).first()).toBeVisible()

  // Results: her five stars don't count (only Ben's two), and she was at every tree
  await anna.goto(`/runde/${code}/ergebnis`)
  await expect(anna.getByText('Du warst bei allen 2 Bäumen, einer davon ist dein eigener.')).toBeVisible()
  await anna.getByText('Dein Rückblick').click()
  await expect(anna.getByRole('row', { name: /1 Familie Huber/ })).toContainText('dein Baum')
  await expect(anna.getByRole('row', { name: /1 Familie Huber/ })).toContainText('2,0')

  // Organizer: exports from the results page
  await page.goto(`/runde/${code}/ergebnis`)
  await page.getByRole('link', { name: 'Urkunden, Excel und Fotos' }).click()
  const downloading = page.waitForEvent('download')
  await page.getByRole('link', { name: 'Excel-Datei' }).click()
  const download = await downloading
  expect(download.suggestedFilename()).toBe('e2e-eigener-baum-ergebnis.xlsx')
  expect(Object.keys(unzipSync(new Uint8Array(await readFile((await download.path())!))))).toContain('xl/workbook.xml')
  // No photos in this round: nothing to offer
  await expect(page.getByRole('button', { name: 'Alle Fotos' })).toHaveCount(0)

  await page.getByRole('link', { name: 'Urkunden', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Urkunden' })).toBeVisible()
  await expect(page.getByRole('listitem', { name: '1. Platz: Omas Baum' })).toBeVisible()
  await expect(page.getByRole('listitem', { name: '2. Platz: Familie Huber' })).toBeVisible()
})
