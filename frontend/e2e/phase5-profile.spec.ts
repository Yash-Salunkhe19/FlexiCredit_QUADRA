import { expect, test } from '@playwright/test'
import { formatInr } from '../src/lib/format'
import { api, asWorker, asWorkerApp, watch } from './helpers'

for (const id of ['ravi', 'kavita', 'imran']) {
  test(`profile and record details match the backend for ${id}`, async ({ page }) => {
    const w = watch(page)
    const me = asWorker(id)
    const [worker, profile, cleaning, income] = await Promise.all([api(`/workers/${id}`, undefined, me), api(`/workers/${id}/financial-profile`, undefined, me), api(`/transactions/cleaning-summary?worker_id=${id}`, undefined, me), api(`/income/${id}/analytics`, undefined, me)])
    await asWorkerApp(page, id)
    await page.goto('/worker/profile')
    await expect(page.getByRole('heading', { name: worker.name })).toBeVisible()
    await expect(page.getByText(`Demo ID: ${id}`)).toBeVisible()
    await expect(page.getByTestId('profile-safety')).toHaveText(formatInr(worker.liquidity_buffer))
    await expect(page.getByTestId('profile-months')).toHaveText(String(income.months_observed))
    await expect(page.getByTestId('profile-records')).toHaveText(String(cleaning.data_quality.total_records))
    await expect(page.getByTestId('profile-used')).toHaveText(String(cleaning.data_quality.counted_records))
    await expect(page.getByTestId('profile-quality')).toContainText(`(${cleaning.data_quality.usable_pct}%)`)
    for (const s of profile.income_sources) await expect(page.locator('main').getByText(s.name, { exact: true })).toBeVisible()
    await w.clean()
  })
}

test('the language chosen here applies everywhere and is remembered', async ({ page }) => {
  await asWorkerApp(page)
  await page.goto('/worker/profile')
  await expect(page.getByText('has not been checked by a professional translator')).toBeVisible()
  await page.getByRole('radio', { name: 'मराठी' }).check()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('प्रोफाइल')
  await expect(page.getByTestId('profile-work')).toHaveText('डिलिव्हरी पार्टनर')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'mr')
  await page.getByRole('link', { name: 'कमाई', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('माझी कमाई')
})

test('it says plainly that this is a demo without sign-in, and can switch profile', async ({ page }) => {
  await asWorkerApp(page)
  const others: string[] = []
  page.on('request', (r) => { if (/\/workers(\?|$)|\/workers\/(?!ravi)/.test(new URL(r.url()).pathname + new URL(r.url()).search) && r.method() !== 'OPTIONS') others.push(r.url()) })
  await page.goto('/worker/profile')
  await expect(page.getByText('no password or sign-in')).toBeVisible()
  await expect(page.getByTestId('profile-records')).toBeVisible()
  expect(others, 'the worker app never asks for other people').toEqual([])
  await page.getByRole('link', { name: 'Choose another demo profile' }).click()
  await expect(page).toHaveURL(/\/$/)
})
