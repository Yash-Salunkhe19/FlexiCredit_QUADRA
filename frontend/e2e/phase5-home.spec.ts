import { expect, test } from '@playwright/test'
import { formatInr } from '../src/lib/format'
import { api, asWorker, asWorkerApp, watch } from './helpers'

for (const id of ['ravi', 'arjun', 'meena']) {
  test(`home shows exactly what the backend returned for ${id}`, async ({ page }) => {
    const w = watch(page)
    const mine = asWorker(id)
    const [profile, income, a, alerts, tips] = await Promise.all([api(`/workers/${id}/financial-profile`, undefined, mine), api(`/income/${id}/analytics`, undefined, mine), api(`/affordability/${id}`, undefined, mine), api(`/alerts/${id}?language=en`, undefined, mine), api(`/recommendations/${id}?language=en`, undefined, mine)])
    const month = profile.monthly_summaries.at(-1)
    await asWorkerApp(page, id)
    await page.goto('/worker')
    await expect(page.getByRole('heading', { level: 1 })).toContainText(profile.worker.name)
    for (const [testId, value] of [['home-earned', month.net_income], ['home-expenses', month.essential_expenses], ['home-emis', profile.total_existing_emi], ['home-savings', profile.latest_balance.savings], ['home-balance', profile.latest_balance.available_balance], ['home-average', income.average_income], ['home-careful', income.conservative_income], ['home-max-emi', a.maximum_affordable_emi], ['home-planned', a.proposed_emi], ['home-left', a.repayment_headroom.replace('-', '')]])
      await expect(page.getByTestId(testId), testId).toHaveText(formatInr(value))
    for (const alert of alerts.alerts.slice(0, 2)) await expect(page.getByText(alert.message.text)).toBeVisible()
    await expect(page.getByText(tips.recommendations[0].text)).toBeVisible()
    await expect(page.getByText('Not a loan offer or approval')).toBeVisible()
    await w.clean()
  })
}

test('Ravi matches the agreed figures', async ({ page }) => {
  await asWorkerApp(page)
  await page.goto('/worker')
  for (const [testId, text] of [['home-average', '₹29,000'], ['home-careful', '₹25,500'], ['home-max-emi', '₹4,500'], ['home-planned', '₹3,800'], ['home-left', '₹700']] as const) await expect(page.getByTestId(testId)).toHaveText(text)
})

test('short history is explained, not guessed', async ({ page }) => {
  await asWorkerApp(page, 'imran')
  await page.goto('/worker')
  await expect(page.getByTestId('home-max-emi')).toHaveText('—')
  await expect(page.getByTestId('home-careful')).toHaveText('—')
  await expect(page.getByText('More records needed')).toBeVisible()
  await expect(page.getByText('needs more months of records')).toBeVisible()
})

test('home links lead to the simulator, insights, income and readiness', async ({ page }) => {
  await asWorkerApp(page)
  for (const [name, url] of [['Earn 20% less', /simulator\?less=20$/], ['See all', /insights$/], ['See all income', /income$/], ['See how this is worked out', /readiness$/]] as const) {
    await page.goto('/worker')
    await page.getByRole('link', { name, exact: true }).click()
    await expect(page).toHaveURL(url)
  }
})

test('one failed section does not hide the others', async ({ page }) => {
  await page.route('**/affordability/ravi', (r) => r.abort())
  await asWorkerApp(page)
  await page.goto('/worker')
  await expect(page.getByRole('alert')).toContainText('cannot be reached')
  await expect(page.getByTestId('home-average')).toHaveText('₹29,000')
  await expect(page.getByTestId('home-max-emi')).toHaveCount(0)
})
