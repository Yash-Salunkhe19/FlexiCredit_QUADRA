import { expect, test } from '@playwright/test'
import { formatInr } from '../src/lib/format'
import { api, watch } from './helpers'

test('the planner starts with the current proposal and shows the engine result', async ({ page }) => {
  const w = watch(page)
  const { principal, plan } = await api('/repayment/options', { worker_id: 'ravi' })
  await page.goto('/lender/repayment/ravi')
  await expect(page.getByLabel('Loan amount (₹)')).toHaveValue(principal)
  await expect(page.getByTestId('plan-duration')).toHaveText('12 months')
  await expect(page.getByTestId('plan-limit')).toHaveText('₹4,500')
  await expect(page.getByTestId('plan-amount')).toHaveText(formatInr(plan.amount_that_would_fit))
  const table = page.getByRole('region', { name: 'Durations compared' })
  for (const o of plan.options) {
    const row = table.getByRole('row', { name: new RegExp(`^${o.tenure_months} months`) })
    for (const v of [o.emi, o.total_interest, o.total_repayment]) await expect(row).toContainText(formatInr(v))
  }
  await expect(page.getByText("needs the lender's approval")).toBeVisible()
  await expect(page.getByText(/Day 10/)).toContainText('Suggested')
  await w.clean()
})

test('terms, durations, amounts and limits all reach the engine', async ({ page }) => {
  await page.goto('/lender/repayment/ravi')
  await expect(page.getByTestId('plan-duration')).toHaveText('12 months')
  await page.getByLabel('Loan amount (₹)').fill('30000')
  await page.getByLabel('Interest rate (% a year)').fill('18.5')
  await page.getByRole('checkbox', { name: '6', exact: true }).uncheck()
  await page.getByRole('checkbox', { name: '36' }).check()
  await page.getByLabel('Monthly amounts to try (₹)').pressSequentially('1000, 100')
  await page.getByRole('radio', { name: /A lean month too/ }).check()
  const body = { worker_id: 'ravi', principal: '30000', annual_rate_pct: '18.5', tenures_months: [12, 18, 24, 36], instalments: ['1000', '100'], constraint: 'lean' }
  const sent = page.waitForRequest((r) => r.url().endsWith('/repayment/options') && r.method() === 'POST' && r.postData()!.includes('30000'))
  await page.getByRole('button', { name: 'Compare options' }).click()
  expect((await sent).postDataJSON()).toEqual(body)
  const { plan } = await api('/repayment/options', body)
  await expect(page.getByTestId('plan-limit')).toHaveText(formatInr(plan.emi_limit))
  await expect(page.getByTestId('plan-duration')).toHaveText(plan.recommended_tenure_months ? `${plan.recommended_tenure_months} months` : 'None fits')
  const tried = page.getByRole('region', { name: 'Monthly amounts compared' })
  await expect(tried.getByRole('row', { name: /₹100 / })).toContainText('Not cleared within 120 months')
  await page.getByRole('button', { name: 'Reset' }).click()
  await expect(page.getByTestId('plan-limit')).toHaveText('₹4,500')
})

test('no fitting option, short history, bad input and failure', async ({ page }) => {
  await page.goto('/lender/repayment/arjun')
  await expect(page.getByTestId('plan-duration')).toHaveText('None fits')
  await page.goto('/lender/repayment/imran')
  await expect(page.getByText('More history is needed')).toBeVisible()
  await page.goto('/lender/repayment/ravi')
  await expect(page.getByTestId('plan-duration')).toHaveText('12 months')
  await page.getByLabel('Loan amount (₹)').fill('0')
  await page.getByRole('button', { name: 'Compare options' }).click()
  await expect(page.getByRole('alert')).toContainText('above zero')
  await page.route('**/repayment/options', (r) => r.abort())
  await page.getByLabel('Loan amount (₹)').fill('20000')
  await page.getByRole('button', { name: 'Compare options' }).click()
  await expect(page.getByRole('alert')).toContainText('cannot be reached')
  await expect(page.getByTestId('plan-duration')).toHaveCount(0)
})
