import { expect, test } from '@playwright/test'
import { formatInr } from '../src/lib/format'
import { api, asWorker, asWorkerApp, watch } from './helpers'

for (const id of ['ravi', 'fatima', 'kavita']) {
  test(`income figures match the backend for ${id}`, async ({ page }) => {
    const w = watch(page)
    const income = await api(`/income/${id}/analytics`, undefined, asWorker(id))
    await asWorkerApp(page, id)
    await page.goto('/worker/income')
    await expect(page.getByText(`Based on ${income.months_observed} months`)).toBeVisible()
    for (const [testId, key] of [['income-average', 'average_income'], ['income-careful', 'conservative_income'], ['income-min', 'minimum_income'], ['income-max', 'maximum_income']]) await expect(page.getByTestId(testId!)).toHaveText(formatInr(income[key!]))
    await expect(page.getByTestId('income-variation')).toContainText(`(${income.variation_pct}%)`)
    for (const s of income.sources) await expect(page.getByRole('listitem').filter({ hasText: s.source_name }).filter({ hasText: `${s.share_pct}%` }).first()).toBeVisible()
    if (income.payout_gaps.length) await expect(page.getByText(`${income.payout_gaps[0].gap_days} days without a payout`).first()).toBeVisible()
    else await expect(page.getByText('No unusual delays found')).toBeVisible()
    await page.getByText('Show as a list').click()
    const rows = page.getByRole('list', { name: 'Month by month' }).getByRole('listitem')
    await expect(rows).toHaveCount(income.monthly.length)
    await expect(rows.first()).toContainText(formatInr(income.monthly.at(-1).net_income))
    await w.clean()
  })
}

test('the explanation comes from the backend, in the chosen language', async ({ page }) => {
  await asWorkerApp(page, 'ravi', 'mr')
  const [latest] = (await api('/assessments?worker_id=ravi&limit=1')).items
  const { explanation } = await api(`/assessments/${latest.id}/explanation?language=mr`)
  await page.goto('/worker/income')
  await expect(page.getByText(explanation.find((m: any) => m.code === 'conservative_income').text)).toBeVisible()
})

test('records can be filtered and extended', async ({ page }) => {
  await asWorkerApp(page)
  await page.goto('/worker/income')
  await page.getByRole('radio', { name: 'Records' }).check()
  const list = page.getByRole('list', { name: 'Records' }).getByRole('listitem')
  const all = await api('/transactions?worker_id=ravi&limit=30', undefined, asWorker('ravi'))
  await expect(list).toHaveCount(15)
  await expect(page.getByText(`Showing 15 of ${all.total}`)).toBeVisible()
  await expect(list.first()).toContainText(all.items[0].description)
  await expect(list.first()).toContainText(`+${formatInr(all.items[0].amount)}`)
  await expect(list.first()).toContainText('Money in')
  await page.getByRole('button', { name: 'Show more' }).click()
  await expect(list).toHaveCount(30)
  await page.getByRole('radio', { name: 'EMI payment' }).check()
  const emis = await api('/transactions?worker_id=ravi&limit=15&classification=emi_payment', undefined, asWorker('ravi'))
  await expect(page.getByText(`of ${emis.total}`)).toBeVisible()
  await expect(list).toHaveCount(emis.items.length)
  await expect(list.first()).toContainText('Money out')
})

test('incomplete records are shown as they are', async ({ page }) => {
  await asWorkerApp(page, 'suresh')
  const { items } = await api('/transactions?worker_id=suresh&limit=500', undefined, asWorker('suresh'))
  const odd = items.filter((x: any) => x.reason !== 'counted').length
  await page.route(/\/transactions\?.*limit=15\b/, (r) => r.continue({ url: r.request().url().replace('limit=15', 'limit=500') }))
  await page.goto('/worker/income')
  await page.getByRole('radio', { name: 'Records' }).check()
  await expect(page.getByRole('list', { name: 'Records' }).getByRole('listitem')).toHaveCount(items.length)
  await expect(page.getByRole('list', { name: 'Records' }).getByText('Not counted')).toHaveCount(odd)
})
