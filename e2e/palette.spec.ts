import { expect, test } from './fixtures'

test('Farbschema: rot-weiß ist Standard, grün-weiß bleibt nach dem Neuladen auf diesem Gerät', async ({ page }) => {
  await page.goto('/')
  const html = page.locator('html')
  await expect(html).toHaveAttribute('data-palette', 'red')
  const fir = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--fir').trim())
  expect(await fir()).toContain('#be1623')

  await page.getByRole('button', { name: 'Grün-weißes Design' }).click()
  await expect(html).toHaveAttribute('data-palette', 'green')
  await page.reload()
  await expect(html).toHaveAttribute('data-palette', 'green')
  expect(await fir()).toContain('#24493a')

  await page.getByRole('button', { name: 'Rot-weißes Design' }).click()
  await expect(html).toHaveAttribute('data-palette', 'red')
})
