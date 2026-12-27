import { expect, type Page, test } from '@playwright/test'
import { asWorkerApp, watch } from './helpers'

const WIDTHS = [360, 375, 390, 768, 1366, 1440]
const SCREENS = ['', '/readiness', '/income', '/simulator?less=20', '/planner', '/insights', '/profile']

async function settled(page: Page, path: string) {
  await page.goto(`/worker${path}`)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.waitForLoadState('networkidle')
  await expect(page.locator('main [role=status]').filter({ hasText: /…|Loading/ })).toHaveCount(0)
}

/** Every rupee figure on the screen, in a fixed order, since sentence order differs between languages. */
const figures = async (page: Page) => ((await page.locator('main').innerText()).match(/₹[\d,.]*\d/g) ?? []).sort()

for (const language of ['en', 'hi', 'mr']) {
  test(`every worker screen fits every width in ${language}`, async ({ page }) => {
    test.setTimeout(120_000)
    const w = watch(page)
    await asWorkerApp(page, 'ravi', language)
    for (const path of SCREENS) {
      await settled(page, path)
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 800 })
        // Charts redraw just after the width changes, so allow a moment; a real overflow never goes away.
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), { message: `${path || '/'} at ${width}px scrolls sideways`, timeout: 3000 }).toBeLessThanOrEqual(0)
        await w.clean()
        const problems = await page.evaluate(() => {
          const found: string[] = []
          for (const e of document.querySelectorAll('.num')) {
            const text = e.textContent ?? ''
            // A lone figure must stay on one line; sentences may wrap.
            if (!/^[−+-]?₹[\d,.]+$/.test(text)) continue
            const range = document.createRange()
            range.selectNodeContents(e)
            if (new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1) found.push(`wrapped: ${text}`)
          }
          for (const e of document.querySelectorAll('nav a')) {
            const r = e.getBoundingClientRect()
            if (r.height < 44 || r.width < 44) found.push(`small target: ${e.textContent}`)
            if (r.bottom > innerHeight + 1 || r.right > innerWidth + 1) found.push(`off screen: ${e.textContent}`)
          }
          return found
        })
        expect(problems, `${path || '/'} at ${width}px`).toEqual([])
      }
    }
  })
}

test('figures are identical in all three languages', async ({ page }) => {
  test.setTimeout(120_000)
  await asWorkerApp(page, 'ravi', 'en')
  for (const path of SCREENS) {
    await settled(page, path)
    const english = await figures(page)
    expect(english.length, path).toBeGreaterThan(0)
    for (const language of ['hi', 'mr']) {
      await page.getByRole('banner').getByRole('combobox').selectOption(language)
      await expect(page.locator('html')).toHaveAttribute('lang', language)
      // Backend sentences are fetched again in the new language, so wait for them; a real difference never settles.
      await expect.poll(() => figures(page), { message: `${path || '/'} in ${language}` }).toEqual(english)
    }
    await page.getByRole('banner').getByRole('combobox').selectOption('en')
  }
})
