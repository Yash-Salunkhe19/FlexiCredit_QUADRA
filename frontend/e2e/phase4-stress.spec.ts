import { expect, test } from '@playwright/test'
import { formatInr } from '../src/lib/format'
import { api, watch } from './helpers'

test('stress test shows the agreed figures for Ravi', async ({ page }) => {
  const w = watch(page)
  await page.goto('/lender/stress/ravi')
  await expect(page.getByTestId('position-normal')).toHaveText('+₹4,200')
  await expect(page.getByTestId('position-lean')).toHaveText('−₹2,800')
  await expect(page.getByTestId('position-severe')).toHaveText('−₹10,300')
  await expect(page.getByText('does not by itself mean a missed payment or default')).toBeVisible()
  await w.clean()
})

test('stress controls recalculate in the backend and can be reset', async ({ page }) => {
  await page.goto('/lender/stress/ravi')
  await page.getByLabel('Lean month income (₹)').fill('20000')
  await page.getByLabel('Proposed EMI (₹)').fill('1000')
  const sent = page.waitForRequest((r) => r.url().endsWith('/stress-tests/run') && r.method() === 'POST')
  await page.getByRole('button', { name: 'Run stress test' }).click()
  expect((await sent).postDataJSON()).toMatchObject({ worker_id: 'ravi', proposed_emi: '1000', scenario_incomes: { lean: '20000' } })
  const expected = await api('/stress-tests/run', { worker_id: 'ravi', proposed_emi: '1000', scenario_incomes: { lean: '20000' } })
  for (const s of expected.scenarios) await expect(page.getByTestId(`position-${s.name}`)).toHaveText(formatInr(s.cash_above_buffer, { sign: true }))
  await expect(page.getByText('Standard scenario: −₹2,800')).toBeVisible()
  await page.getByRole('button', { name: 'Reset' }).click()
  await expect(page.getByTestId('position-lean')).toHaveText('−₹2,800')
  expect((await api('/stress-tests/ravi/comparison')).scenarios[1].cash_above_buffer).toBe('-2800.00') // nothing was saved
})

test('stress inputs are checked and a failed run is shown', async ({ page }) => {
  await page.goto('/lender/stress/ravi')
  await page.getByLabel('Proposed EMI (₹)').fill('-1')
  await page.getByRole('button', { name: 'Run stress test' }).click()
  await expect(page.getByRole('alert')).toContainText('above zero')
  await page.route('**/stress-tests/run', (r) => r.abort())
  await page.getByLabel('Proposed EMI (₹)').fill('3000')
  await page.getByRole('button', { name: 'Run stress test' }).click()
  await expect(page.getByRole('alert')).toContainText('cannot be reached')
  await expect(page.getByRole('img', { name: /Cash above or below/ })).toHaveCount(0)
  await expect(page.getByTestId('position-lean')).toHaveCount(0) // no old figures passed off as the new result
})

test('missing history is explained, not guessed', async ({ page }) => {
  await page.goto('/lender/stress/imran')
  await expect(page.getByText('no stress test was run')).toBeVisible()
})
