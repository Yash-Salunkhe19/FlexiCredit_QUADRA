import { expect, test } from '@playwright/test'
import { watch } from './helpers'

for (const width of [360, 768, 1366, 1440]) {
  test(`phase 4 screens and their tables fit ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    const w = watch(page)
    for (const [path, ready] of [['stress/ravi', 'position-severe'], ['twin/ravi', 'twin-max-emi'], ['repayment/ravi', 'plan-duration'], ['fairness', 'fairness-checked']] as const) {
      await page.goto(`/lender/${path}`)
      await expect(page.getByTestId(ready)).toBeVisible()
      await w.clean()
      for (const table of await page.locator('[role=region]:has(table)').all())
        expect(await table.evaluate((e) => e.scrollWidth - e.clientWidth), `${path} table scrolls sideways`).toBeLessThanOrEqual(0)
    }
  })
}

test('the menu reaches every section and keeps the applicant', async ({ page }) => {
  await page.goto('/lender/applicants/ravi')
  const menu = page.getByRole('navigation', { name: 'Lender dashboard' })
  for (const [link, heading] of [['Stress Testing', 'Stress Testing'], ['Financial Digital Twin', 'Financial Digital Twin'], ['Repayment Planner', 'Adaptive Repayment Planner'], ['Fairness Lab', 'Fairness Lab'], ['Income Intelligence', 'Income Intelligence']] as const) {
    await menu.getByRole('link', { name: link }).click()
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
  }
  await expect(page).toHaveURL(/income\/ravi/)
})
