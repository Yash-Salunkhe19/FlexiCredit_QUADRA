import { expect, test } from '@playwright/test'
import { api, asWorker, asWorkerApp, watch } from './helpers'

for (const [id, language] of [['suresh', 'en'], ['arjun', 'hi'], ['ravi', 'mr']] as const) {
  test(`alerts, suggestions and cushion match the backend for ${id} in ${language}`, async ({ page }) => {
    const w = watch(page)
    const me = asWorker(id)
    const [{ alerts }, { recommendations }, r] = await Promise.all([api(`/alerts/${id}?language=${language}`, undefined, me), api(`/recommendations/${id}?language=${language}`, undefined, me), api(`/affordability/${id}/resilience`, undefined, me)])
    await asWorkerApp(page, id, language)
    await page.goto('/worker/insights')
    for (const a of alerts) await expect(page.locator('main').getByText(a.message.text)).toBeVisible()
    for (const x of recommendations) await expect(page.locator('main').getByText(x.text).first()).toBeVisible()
    await expect(page.getByTestId('resilience')).toHaveText(r.score)
    for (const f of r.factors) await expect(page.locator('main')).toContainText(f.points)
    await w.clean()
  })
}

test('each alert has a title, a severity in words, a reason and a next step', async ({ page }) => {
  await asWorkerApp(page, 'suresh')
  await page.goto('/worker/insights')
  const alerts = page.getByRole('list', { name: 'Alerts' }).locator('> li')
  await expect(alerts).toHaveCount(4)
  const drop = alerts.filter({ hasText: 'Earnings dropped' })
  await expect(drop).toContainText('Needs attention')
  await expect(drop).toContainText('at least 20% below')
  await expect(alerts.filter({ hasText: 'Savings are low' })).toContainText('What may help: Build savings by ₹10,800')
  await expect(page.locator('main')).toContainText('not a credit score')
  await drop.getByRole('link').click()
  await expect(page).toHaveURL(/simulator\?less=20/)
})

test('earlier alerts appear on request and are marked', async ({ page }) => {
  await asWorkerApp(page, 'arjun')
  const { alerts } = await api('/alerts/arjun?include_past=true', undefined, asWorker('arjun'))
  await page.goto('/worker/insights')
  await expect(page.getByRole('list', { name: 'Alerts' }).locator('> li')).toHaveCount(alerts.filter((a: any) => a.is_current).length)
  await page.getByRole('radio', { name: 'Include earlier' }).check()
  await expect(page.getByRole('list', { name: 'Alerts' }).locator('> li')).toHaveCount(alerts.length)
  await expect(page.getByText('Earlier, Aug 2026.')).toBeVisible()
})

test('nothing is invented when there is nothing to show', async ({ page }) => {
  await asWorkerApp(page, 'fatima')
  await page.goto('/worker/insights')
  await expect(page.getByText('No alerts right now')).toBeVisible()
  await page.evaluate(() => sessionStorage.setItem('flexicredit.workerId', 'imran'))
  await page.reload()
  await expect(page.getByText('No score is guessed in its place')).toBeVisible()
  await expect(page.getByTestId('resilience')).toHaveCount(0)
})

test('a worker who was never assessed is told so', async ({ page }) => {
  await asWorkerApp(page)
  await page.route('**/recommendations/**', (r) => r.fulfill({ status: 404, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ success: false, data: null, error: { code: 'not_found', message: 'No assessment', details: [] } }) }))
  await page.goto('/worker/insights')
  await expect(page.getByText('Suggestions appear after your first assessment')).toBeVisible()
})
