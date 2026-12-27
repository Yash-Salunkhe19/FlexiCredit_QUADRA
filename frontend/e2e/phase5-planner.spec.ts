import { expect, type Page, test } from '@playwright/test'
import { formatInr } from '../src/lib/format'
import { api, asWorker, asWorkerApp, watch } from './helpers'

const plan = (id: string, body: object = {}) => api('/repayment/options', { worker_id: id, ...body }, asWorker(id))
const option = (page: Page, months: number) => page.getByRole('radio', { name: new RegExp(`^${months} months`) })

async function shows(page: Page, o: any) {
  await expect(page.getByTestId('plan-emi')).toHaveText(formatInr(o.emi))
  await expect(page.getByTestId('plan-duration')).toHaveText(`${o.tenure_months} months`)
  await expect(page.getByTestId('plan-total')).toHaveText(formatInr(o.total_repayment))
  await expect(page.getByTestId('plan-interest')).toHaveText(formatInr(o.total_interest))
  await expect(page.getByTestId('plan-headroom')).toHaveText(formatInr(o.headroom.replace('-', '')))
  for (const s of ['normal', 'lean', 'severe']) await expect(page.getByTestId(`plan-${s}`)).toContainText(formatInr(o.scenario_positions[s].replace('-', '')))
}

test('the suggestion and every duration match the backend', async ({ page }) => {
  const w = watch(page)
  const { principal, plan: p } = await plan('ravi')
  await asWorkerApp(page)
  await page.goto('/worker/readiness')
  await page.getByRole('link', { name: 'Compare repayment options' }).click()
  await expect(page.getByLabel('Loan amount (₹)')).toHaveValue(principal.replace(/\.00$/, ''))
  await expect(page.getByTestId('plan-limit')).toContainText(formatInr(p.emi_limit))
  await expect(option(page, p.recommended_tenure_months)).toBeChecked()
  await expect(page.getByTestId('plan-day')).toHaveText(`Day ${p.recommended_due_day} of the month`)
  for (const o of p.options) {
    await option(page, o.tenure_months).check()
    await shows(page, o)
  }
  await expect(page.getByText('Compared with the suggestion')).toBeVisible()
  await expect(page.getByText('No lender has agreed to them')).toBeVisible()
  await expect(page.locator('main')).not.toContainText(/approved|guaranteed/i)
  await w.clean()
})

test('loan amount, own instalment, limit and day can be changed', async ({ page }) => {
  await asWorkerApp(page)
  await page.goto('/worker/planner')
  await expect(page.getByTestId('plan-emi')).toBeVisible() // the backend's own loan amount has arrived
  await page.getByLabel('Loan amount (₹)').fill('60000')
  await page.getByLabel('A monthly amount you prefer (₹)').fill('4000')
  let { plan: p } = await plan('ravi', { principal: '60000', instalments: ['4000'] })
  await expect(page.getByText(`${formatInr('4000')} a month would clear the loan in ${p.instalments[0].months_needed} months`)).toBeVisible()
  await shows(page, p.options.find((o: any) => o.tenure_months === p.recommended_tenure_months))
  await page.getByRole('radio', { name: 'Day 20 of the month' }).check()
  await expect(page.getByTestId('plan-day')).toHaveText('Day 20 of the month')
  await page.getByRole('radio', { name: 'Very hard month' }).check()
  p = (await plan('ravi', { principal: '60000', instalments: ['4000'], constraint: 'severe' })).plan
  await expect(page.getByTestId('plan-limit')).toContainText(formatInr(p.emi_limit))
  await expect(page.getByText('None of these durations stays within the limit')).toBeVisible()
})

test('bad amounts are explained and not sent', async ({ page }) => {
  await asWorkerApp(page)
  await page.goto('/worker/planner')
  await expect(page.getByTestId('plan-emi')).toBeVisible()
  const sent: string[] = []
  page.on('request', (r) => { if (r.method() === 'POST') sent.push(r.url()) })
  await page.getByLabel('Loan amount (₹)').fill('-5')
  await expect(page.getByRole('alert')).toContainText('above zero')
  await page.waitForTimeout(700)
  expect(sent).toEqual([])
})

test('no room, too little history and failure are each explained', async ({ page }) => {
  await asWorkerApp(page, 'arjun')
  await page.goto('/worker/planner')
  await expect(page.getByText('There is no room for a new instalment')).toBeVisible()
  await page.route('**/repayment/options', (r) => r.abort())
  await page.reload()
  await expect(page.getByRole('alert')).toContainText('cannot be reached')
  await expect(page.getByTestId('plan-emi')).toHaveCount(0)
})

test('too little history is explained', async ({ page }) => {
  await asWorkerApp(page, 'imran')
  await page.goto('/worker/planner')
  await expect(page.getByText('More months of records are needed')).toBeVisible()
})
