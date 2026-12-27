import { expect, test } from '@playwright/test'
import { formatInr } from '../src/lib/format'
import { api, watch } from './helpers'

test('a lasting 20% income decrease matches the engine', async ({ page }) => {
  const w = watch(page)
  await page.goto('/lender/twin/ravi')
  await expect(page.getByTestId('twin-income')).toHaveText('₹29,000')
  await page.getByRole('textbox', { name: 'Income decrease' }).fill('20')
  await expect(page.getByText('Changes not applied yet')).toBeVisible()
  await expect(page.getByTestId('twin-income')).toHaveText('₹29,000')
  await page.getByRole('radio', { name: /Lasting change/ }).check()
  await page.getByRole('button', { name: 'Run simulation' }).click()
  const { simulated: s } = await api('/digital-twin/simulate', { worker_id: 'ravi', income_decrease_pct: '20', duration: 'lasting' })
  await expect(page.getByTestId('twin-income')).toHaveText(formatInr(s.month.income))
  await expect(page.getByTestId('twin-cash-flow')).toHaveText(formatInr(s.month.cash_flow, { sign: true }))
  await expect(page.getByTestId('twin-savings')).toHaveText(formatInr(s.month.savings_after))
  await expect(page.getByTestId('twin-max-emi')).toHaveText('₹0')
  await expect(page.getByText('No capacity')).toBeVisible()
  await expect(page.getByTestId('twin-explanation')).toContainText('affordability was recalculated')
  await page.getByRole('button', { name: 'Show table: Stress scenarios' }).click()
  await expect(page.getByRole('row', { name: /Severe/ })).toContainText('−₹13,200')
  await w.clean()
  await page.goto('/lender/affordability/ravi')
  await expect(page.getByTestId('max-emi')).toHaveText('₹4,500') // the real profile is untouched
})

test('every control reaches the engine', async ({ page }) => {
  await page.goto('/lender/twin/ravi')
  await page.getByRole('textbox', { name: 'Days without work' }).fill('5')
  await page.getByLabel('Unexpected expense, once (₹)').fill('8000')
  await page.getByLabel('Extra monthly expenses (₹)').fill('500')
  await page.getByText('Lower payouts from one source').click()
  await page.getByRole('textbox', { name: 'SwiftDrop (synthetic)' }).fill('30')
  const body = { worker_id: 'ravi', income_decrease_pct: '0', days_without_work: 5, working_days_per_month: 26, unexpected_expense: '8000', monthly_expense_increase: '500', payout_reductions_pct: { 'ravi-swiftdrop': '30' }, duration: 'one_month' }
  const sent = page.waitForRequest((r) => r.url().endsWith('/digital-twin/simulate') && r.method() === 'POST' && r.postData()!.includes('8000'))
  await page.getByRole('button', { name: 'Run simulation' }).click()
  expect((await sent).postDataJSON()).toEqual(body)
  const { simulated: s } = await api('/digital-twin/simulate', body)
  await expect(page.getByTestId('twin-income')).toHaveText(formatInr(s.month.income))
  await expect(page.getByTestId('twin-cash-flow')).toHaveText(formatInr(s.month.cash_flow, { sign: true }))
  await expect(page.getByTestId('twin-max-emi')).toHaveText('₹4,500') // one month does not change the long-term estimate
  await expect(page.getByText(`${formatInr(s.month.unfunded_gap)} is not covered`)).toBeVisible()
})

test('slider, quick example, reset, invalid input and failure', async ({ page }) => {
  await page.goto('/lender/twin/ravi')
  await expect(page.getByTestId('twin-income')).toHaveText('₹29,000')
  await page.getByRole('button', { name: 'Income −30%' }).click()
  await expect(page.getByTestId('twin-income')).toHaveText('₹20,300')
  await page.getByRole('button', { name: 'Reset' }).click()
  await expect(page.getByTestId('twin-income')).toHaveText('₹29,000')
  const slider = page.getByRole('slider', { name: 'Income decrease slider' })
  await slider.focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('textbox', { name: 'Income decrease' })).toHaveValue('5')
  await page.getByRole('textbox', { name: 'Days without work' }).fill('27')
  await page.getByRole('button', { name: 'Run simulation' }).click()
  await expect(page.getByRole('alert')).toContainText('from 0 to 26')
  await page.getByRole('textbox', { name: 'Days without work' }).fill('0')
  await page.route('**/digital-twin/simulate', (r) => r.abort())
  await page.getByRole('button', { name: 'Run simulation' }).click()
  await expect(page.getByRole('alert')).toContainText('cannot be reached')
  await expect(page.getByTestId('twin-income')).toHaveCount(0)
})

test('the twin needs enough history', async ({ page }) => {
  await page.goto('/lender/twin/imran')
  await expect(page.getByText('Not enough history to simulate', { exact: true })).toBeVisible()
})
