import { expect, test } from '@playwright/test'
import { formatInr } from '../src/lib/format'
import { api, watch } from './helpers'

const ALL = ['ravi', 'meena', 'arjun', 'fatima', 'suresh', 'kavita', 'imran']

test('every profile shows exactly what the engine returned', async ({ page }) => {
  const w = watch(page)
  for (const id of ALL) {
    const [a, i] = await Promise.all([api(`/affordability/${id}`), api(`/income/${id}/analytics`)])
    await page.goto(`/lender/applicants/${id}`)
    const expected = { average: i.average_income, p25: a.conservative_income, expenses: a.essential_expenses, 'existing-emi': a.existing_emi, buffer: a.liquidity_buffer, 'max-emi': a.maximum_affordable_emi }
    for (const [key, value] of Object.entries(expected)) await expect(page.getByTestId(key), `${id} ${key}`).toHaveText(formatInr(value))
    await w.clean()
  }
})

test('Ravi matches the acceptance figures', async ({ page }) => {
  await page.goto('/lender/applicants/ravi')
  const expected = { average: '₹29,000', p25: '₹25,500', expenses: '₹15,000', 'existing-emi': '₹3,500', buffer: '₹2,500', 'max-emi': '₹4,500' }
  for (const [key, value] of Object.entries(expected)) await expect(page.getByTestId(key)).toHaveText(value)
  await expect(page.getByTestId('resilience')).toHaveText('26.4')
  await page.goto('/lender/affordability/ravi')
  await expect(page.getByTestId('max-emi')).toHaveText('₹4,500')
  await expect(page.getByTestId('proposed-emi')).toHaveText('₹3,800')
  await expect(page.getByTestId('headroom')).toHaveText('₹700')
  await expect(page.getByText('Falls short in the lean and severe scenarios')).toBeVisible()
})

test('transactions can be filtered and paged', async ({ page }) => {
  await page.goto('/lender/applicants/ravi')
  const table = page.getByRole('region', { name: 'Transactions' })
  await expect(page.getByText(/^1–10 of/)).toBeVisible()
  const first = await table.locator('tbody').innerText()
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(page.getByText(/^11–20 of/)).toBeVisible()
  await expect(table.locator('tbody')).not.toHaveText(first)
  await page.getByLabel('Transaction type').selectOption('excluded')
  await expect(table.locator('tbody tr')).toHaveCount(2)
  await expect(table).toContainText('Duplicate across feeds')
  await page.getByLabel('Transaction type').selectOption('loan_disbursement')
  await expect(page.getByText('No records of this type')).toBeVisible()
})

test('income intelligence explains P25, gaps and seasons', async ({ page }) => {
  await page.goto('/lender/income/ravi')
  await expect(page.getByText('12 monthly net earnings were sorted')).toContainText('₹25,500')
  await page.getByRole('button', { name: 'Show table: Monthly net earnings' }).click()
  await expect(page.getByRole('region', { name: 'Monthly net earnings' }).locator('tbody tr')).toHaveCount(12)
  await expect(page.getByText('At least 24 months')).toBeVisible()
  await page.getByLabel('Switch applicant').selectOption('kavita')
  await expect(page).toHaveURL(/income\/kavita/)
  await expect(page.getByText('higher').first()).toBeVisible()
  await page.getByLabel('Switch applicant').selectOption('imran')
  await expect(page.getByText('too few months of history')).toBeVisible()
})

test('EMI comparison uses the backend and validates input', async ({ page }) => {
  await page.goto('/lender/affordability/ravi')
  const box = page.getByLabel('Monthly EMI (₹)')
  await box.fill('-5')
  await page.getByRole('button', { name: 'Compare', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('above zero')
  await box.fill('5200')
  await page.getByRole('button', { name: 'Compare', exact: true }).click()
  await expect(page.getByRole('region', { name: 'EMI comparison' }).getByRole('row', { name: /5,200/ })).toContainText('−₹700')
})

test('unaffordable and incomplete profiles are worded carefully', async ({ page }) => {
  await page.goto('/lender/affordability/arjun')
  await expect(page.getByTestId('max-emi')).toHaveText('₹0')
  await expect(page.getByText('No capacity')).toBeVisible()
  await page.goto('/lender/affordability/imran')
  await expect(page.getByTestId('max-emi')).toHaveText('—')
  await expect(page.getByText('Not enough evidence for an estimate')).toBeVisible()
  await expect(page.getByText(/\b(approved|rejected)\b/i)).toHaveCount(0)
})

test('explainability report, language and history', async ({ page }) => {
  const w = watch(page)
  await page.goto('/lender/explainability/fatima')
  const report = page.getByRole('combobox', { name: 'Report', exact: true })
  await expect(report).toBeVisible()
  const options = report.locator('option')
  const before = await options.count()
  await page.getByRole('button', { name: 'Run new assessment' }).click()
  await expect(options).toHaveCount(Math.min(before + 1, 20))
  await page.getByText('Stress-test findings').click()
  await expect(page.getByRole('region', { name: 'Stress scenarios' })).toBeVisible()
  await page.getByLabel('Explanation language').selectOption('hi')
  await expect(page.getByText('ऋणदाता की मंज़ूरी')).toBeVisible()
  await page.getByLabel('Explanation language').selectOption('mr')
  await expect(page.getByText('कर्जदात्याची मंजुरी')).toBeVisible()
  await w.clean()
})

test('sections ask for an applicant when none is selected', async ({ page }) => {
  await page.goto('/lender/income')
  await page.getByRole('main').getByRole('link', { name: /Ravi/ }).click()
  await expect(page.getByRole('heading', { name: 'Income Intelligence' })).toBeVisible()
  await page.getByRole('navigation').getByRole('link', { name: 'Affordability Assessment' }).click()
  await expect(page).toHaveURL(/affordability\/ravi/)
})

test('the profile does not wait for the worker record before loading figures', async ({ page }) => {
  let release = () => {}
  const held = new Promise<void>((resolve) => { release = resolve })
  await page.route('**/api/v1/workers/ravi', async (r) => { await held; await r.continue() })
  await page.goto('/lender/applicants/ravi')
  await expect(page.getByTestId('max-emi')).toHaveText('₹4,500')
  release()
  await expect(page.getByRole('heading', { level: 1, name: 'Ravi' })).toBeVisible()
})

test('an unknown applicant shows one error, whichever request fails first', async ({ page }) => {
  let release = () => {}
  const held = new Promise<void>((resolve) => { release = resolve })
  await page.route('**/api/v1/workers/ghost', async (r) => { await held; await r.continue() })
  const others = Promise.all(['income/ghost/analytics', 'affordability/ghost', 'cleaning-summary'].map((u) => page.waitForResponse((r) => r.url().includes(u) && r.status() === 404)))
  await page.goto('/lender/applicants/ghost')
  await others
  await expect(page.getByRole('alert')).toHaveCount(0)
  release()
  await expect(page.getByRole('alert')).toHaveCount(1)
  await expect(page.getByRole('alert')).toContainText("'ghost' was not found")
})

for (const width of [360, 768, 1366]) {
  test(`assessment screens fit ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    const w = watch(page)
    const screens = [
      ['/lender/applicants/ravi', page.getByTestId('resilience')],
      ['/lender/income/ravi', page.getByText('12 monthly net earnings were sorted')],
      ['/lender/affordability/ravi', page.getByTestId('headroom')],
      ['/lender/explainability/ravi', page.getByRole('combobox', { name: 'Report', exact: true })],
    ] as const
    for (const [path, ready] of screens) {
      await page.goto(path)
      await expect(ready, path).toBeVisible()
      await page.waitForLoadState('networkidle')
      await w.clean()
    }
  })
}

test('a phone shows the maximum EMI and outcome without scrolling tables', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  const tables = [['/lender', 'Latest assessment of each applicant'], ['/lender/applicants', 'Applicants'], ['/lender/applicants/ravi', 'Transactions']] as const
  for (const [path, name] of tables) {
    await page.goto(path)
    const table = page.getByRole('region', { name, exact: true })
    await expect(table).toBeVisible()
    if (path !== '/lender/applicants/ravi') {
      const row = table.getByRole('row', { name: /Ravi/ })
      await expect(row.getByText('₹4,500')).toBeVisible()
      await expect(row.getByText('Conditional').filter({ visible: true })).toHaveCount(1)
    }
    expect(await table.evaluate((e) => e.scrollWidth - e.clientWidth), `${name} scrolls sideways`).toBe(0)
  }
})
