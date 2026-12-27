import { expect, test } from '@playwright/test'
import { asWorkerApp, watch } from './helpers'

const WIDTHS = [360, 375, 390, 768, 1366, 1440]
const SCREENS = ['/', '/lender', ...['applicants', 'applicants/ravi', 'income/ravi', 'affordability/ravi', 'stress/ravi', 'twin/ravi', 'repayment/ravi', 'explainability/ravi', 'fairness', 'income'].map((s) => `/lender/${s}`)]

// The worker screens have the same check, in three languages, in phase5-screens.spec.ts.
for (const [n, screens] of [SCREENS.slice(0, 6), SCREENS.slice(6)].entries()) {
  test(`every lender screen fits every width (${n + 1} of 2)`, async ({ page }) => {
    test.setTimeout(180_000)
    const w = watch(page)
    for (const path of screens) {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await page.waitForLoadState('networkidle')
      await expect(page.locator('main [role=status]').filter({ hasText: /Loading/ })).toHaveCount(0)
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 800 })
        await expect.poll(() => page.evaluate(() => {
          const found: string[] = []
          const over = document.documentElement.scrollWidth - document.documentElement.clientWidth
          if (over > 0) found.push(`page is ${over}px too wide`)
          for (const e of document.querySelectorAll('[role=region]:has(table)')) if (e.scrollWidth > e.clientWidth) found.push(`table scrolls: ${e.getAttribute('aria-label')}`)
          for (const e of document.querySelectorAll<HTMLElement>('main .num, main button, main h1, main h2')) {
            if (!e.offsetParent) continue
            const r = e.getBoundingClientRect()
            if (r.right > innerWidth + 1 || r.left < -1) found.push(`off screen: ${e.textContent}`)
            if (!/^[−+-]?₹[\d,.]+$/.test(e.textContent ?? '')) continue
            const range = document.createRange()
            range.selectNodeContents(e)
            if (new Set([...range.getClientRects()].map((x) => Math.round(x.top))).size > 1) found.push(`wrapped: ${e.textContent}`)
          }
          // Cards must not cover each other.
          const cards = [...document.querySelectorAll('main .card')].filter((c) => !c.parentElement!.closest('.card')).map((c) => c.getBoundingClientRect())
          cards.forEach((a, i) => cards.slice(i + 1).forEach((b) => { if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) found.push('two cards overlap') }))
          return found
        }), { message: `${path} at ${width}px`, timeout: 4000 }).toEqual([])
      }
    }
    await w.clean()
  })
}

test('replies that are no longer needed are cancelled', async ({ page }) => {
  await page.goto('/lender/affordability/ravi')
  await expect(page.getByTestId('max-emi')).toHaveText('₹4,500')
  await page.route('**/affordability/fatima', async () => {}) // never answers
  const cancelled = page.waitForEvent('requestfailed', (r) => r.url().endsWith('/affordability/fatima'))
  await page.getByLabel('Switch applicant').selectOption('fatima')
  await page.waitForRequest('**/affordability/fatima')
  await page.getByLabel('Switch applicant').selectOption('meena')
  await cancelled
  await expect(page.getByTestId('max-emi')).toContainText('₹')
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('no screen asks for the same thing twice', async ({ page }) => {
  await asWorkerApp(page)
  for (const path of ['/lender', '/lender/applicants/ravi', '/lender/affordability/ravi', '/lender/twin/ravi', '/worker', '/worker/income', '/worker/simulator', '/worker/planner']) {
    const asked: string[] = []
    const note = (r: { url(): string; method(): string; postData(): string | null }) => { if (r.url().includes('/api/v1/') && r.method() !== 'OPTIONS') asked.push(`${r.method()} ${r.url()} ${r.postData() ?? ''}`) }
    page.on('request', note)
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await page.waitForLoadState('networkidle')
    page.off('request', note)
    expect(asked.length, path).toBeGreaterThan(0)
    expect(asked.filter((a, i) => asked.indexOf(a) !== i), path).toEqual([])
  }
})
