import { expect, test } from '@playwright/test'
import { formatInr } from '../src/lib/format'
import { api, asWorker, asWorkerApp, watch } from './helpers'

for (const id of ['ravi', 'fatima', 'arjun', 'suresh']) {
  test(`repayment estimate and its breakdown match the backend for ${id}`, async ({ page }) => {
    const w = watch(page)
    const a = await api(`/affordability/${id}`, undefined, asWorker(id))
    await asWorkerApp(page, id)
    await page.goto('/worker/readiness')
    await expect(page.getByTestId('ready-max-emi')).toHaveText(formatInr(a.maximum_affordable_emi))
    const steps = page.getByRole('list').filter({ hasText: 'Careful income estimate' }).getByRole('listitem')
    await expect(steps).toHaveCount(5)
    for (const [i, value] of [a.conservative_income, a.essential_expenses, a.existing_emi, a.liquidity_buffer, a.formula_result].entries()) await expect(steps.nth(i)).toContainText(formatInr(value))
    await expect(page.getByTestId('ready-planned')).toHaveText(formatInr(a.proposed_emi))
    await expect(page.getByTestId('ready-left')).toHaveText(formatInr(a.repayment_headroom.replace('-', '')))
    if (a.formula_result.startsWith('-')) await expect(page.getByText(`${formatInr(a.monthly_shortfall)} more is needed`)).toBeVisible()
    await expect(page.locator('main')).not.toContainText(/approved|guaranteed|rejected|default/i)
    await w.clean()
  })
}

test('Ravi matches the agreed figures, explained in his language with the same numbers', async ({ page }) => {
  await asWorkerApp(page, 'ravi', 'hi')
  const [latest] = (await api('/assessments?worker_id=ravi&limit=1')).items
  const { explanation } = await api(`/assessments/${latest.id}/explanation?language=hi`)
  await page.goto('/worker/readiness')
  await expect(page.getByTestId('ready-max-emi')).toHaveText('₹4,500')
  await expect(page.getByTestId('ready-left')).toHaveText('₹700')
  await expect(page.getByText(explanation.find((m: any) => m.code === 'maximum_emi').text)).toBeVisible()
})

test('too little history is explained instead of estimated', async ({ page }) => {
  await asWorkerApp(page, 'imran')
  await page.goto('/worker/readiness')
  await expect(page.getByText('We cannot give a reliable estimate yet')).toBeVisible()
  await expect(page.getByText('Months recorded so far: 4')).toBeVisible()
  await expect(page.getByTestId('ready-max-emi')).toHaveCount(0)
})
