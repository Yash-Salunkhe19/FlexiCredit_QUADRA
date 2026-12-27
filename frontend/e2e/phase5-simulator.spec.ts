import { expect, type Page, test } from '@playwright/test'
import { formatInr } from '../src/lib/format'
import { api, asWorker, asWorkerApp, watch } from './helpers'

const base = { worker_id: 'ravi', income_decrease_pct: '0', days_without_work: 0, working_days_per_month: 26, unexpected_expense: '0', payout_reductions_pct: {}, duration: 'lasting' }
const run = (change: object) => api('/digital-twin/simulate', { ...base, ...change }, asWorker('ravi'))

async function matches(page: Page, { current, simulated }: any) {
  for (const [prefix, s] of [['now', current], ['then', simulated]]) {
    for (const [id, value] of [['income', s.month.income], ['cash', s.month.cash_flow], ['savings', s.month.savings_after], ['emi', s.affordability.maximum_affordable_emi]])
      await expect(page.getByTestId(`${prefix}-${id}`), `${prefix}-${id}`).toHaveText(formatInr(value))
  }
}

test('a quick choice runs by itself and matches the engine', async ({ page }) => {
  const w = watch(page)
  await asWorkerApp(page)
  await page.goto('/worker/simulator')
  await expect(page.getByText('Pick a quick choice')).toBeVisible()
  for (const pct of ['10', '20', '30']) {
    await page.getByRole('radio', { name: `−${pct}%` }).check()
    await expect(page.getByRole('region', { name: 'You are testing' })).toContainText(`Income ${pct}% lower`)
    await matches(page, await run({ income_decrease_pct: pct }))
  }
  await page.getByRole('radio', { name: '−20%' }).check()
  await expect(page.getByText('goes from ₹4,500 to ₹0')).toBeVisible()
  await expect(page.getByTestId('then-condition')).toContainText('No room for a new EMI')
  await w.clean()
  await page.goto('/worker/readiness')
  await expect(page.getByTestId('ready-max-emi')).toHaveText('₹4,500') // real records are untouched
})

test('days off, an unexpected cost and lower payouts all reach the engine', async ({ page }) => {
  await asWorkerApp(page)
  await page.goto('/worker/simulator')
  await page.getByRole('textbox', { name: 'Days without work in a month' }).fill('4')
  await expect(page.getByRole('region', { name: 'You are testing' })).toContainText('4 days without work')
  await matches(page, await run({ days_without_work: 4 }))
  await page.getByLabel('Unexpected cost, once (₹)').fill('8000')
  await page.getByText('One platform pays less').click()
  await page.getByRole('textbox', { name: 'SwiftDrop (synthetic)' }).fill('30')
  await page.getByRole('radio', { name: 'Just one month' }).check()
  const change = { days_without_work: 4, unexpected_expense: '8000', payout_reductions_pct: { 'ravi-swiftdrop': '30' }, duration: 'one_month' }
  const result = await run(change)
  await expect(page.getByRole('region', { name: 'You are testing' })).toContainText('SwiftDrop (synthetic) pays 30% less')
  await matches(page, result)
  await expect(page.getByText('stays at ₹4,500')).toBeVisible()
  await expect(page.getByText('does not change the longer-term estimate')).toBeVisible()
  if (result.simulated.month.unfunded_gap !== '0.00') await expect(page.getByText(`${formatInr(result.simulated.month.unfunded_gap)} of the month’s costs`)).toBeVisible()
})

test('home shortcut, slider, start again and bad input', async ({ page }) => {
  await asWorkerApp(page)
  await page.goto('/worker')
  await page.getByRole('link', { name: 'Earn 20% less' }).click()
  await expect(page.getByTestId('then-income')).toHaveText('₹23,200')
  await page.getByRole('slider', { name: 'Lower income slider' }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('region', { name: 'You are testing' })).toContainText('Income 25% lower')
  await page.getByRole('button', { name: 'Start again' }).click()
  await expect(page.getByText('Pick a quick choice')).toBeVisible()
  const sent: string[] = []
  page.on('request', (r) => { if (r.method() === 'POST') sent.push(r.url()) })
  await page.getByRole('textbox', { name: 'Days without work in a month' }).fill('40')
  await expect(page.getByRole('alert')).toContainText('from 0 to 26')
  await page.waitForTimeout(600)
  expect(sent).toEqual([])
  await expect(page.getByText(/increase|earn more|higher income/i)).toHaveCount(0) // decreases only, as the engine supports
})

test('loading and failure are shown, never old results', async ({ page }) => {
  await asWorkerApp(page)
  await page.goto('/worker/simulator?less=10')
  await expect(page.getByTestId('then-emi')).toBeVisible()
  let release = () => {}
  const held = new Promise<void>((r) => { release = r })
  await page.route('**/digital-twin/simulate', async (r) => { if (r.request().method() !== 'POST') return r.continue(); await held; await r.abort() })
  await page.getByRole('radio', { name: '−30%' }).check()
  await expect(page.getByRole('status')).toHaveText('Working it out')
  release()
  await expect(page.getByRole('alert')).toContainText('cannot be reached')
  await expect(page.getByTestId('then-emi')).toHaveCount(0)
})

test('results have the same figures in Marathi, and English-only text says so', async ({ page }) => {
  await asWorkerApp(page, 'ravi', 'mr')
  await page.goto('/worker/simulator?less=20')
  await matches(page, await run({ income_decrease_pct: '20' }))
  await expect(page.getByText('फक्त इंग्रजीत उपलब्ध')).toBeVisible()
})

test('too little history is explained', async ({ page }) => {
  await asWorkerApp(page, 'imran')
  await page.goto('/worker/simulator?less=20')
  await expect(page.getByText('More months of records are needed')).toBeVisible()
})
