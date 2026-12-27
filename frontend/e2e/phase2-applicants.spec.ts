import { expect, test } from '@playwright/test'
import { api, watch } from './helpers'

test('overview shows real counts and latest assessments', async ({ page }) => {
  const w = watch(page)
  const workers = await api('/workers?limit=100')
  await page.goto('/lender')
  await expect(page.getByTestId('total-applicants')).toHaveText(String(workers.total))
  const table = page.getByRole('region', { name: 'Latest assessment of each applicant' })
  await expect(table.getByRole('link', { name: 'Ravi' })).toBeVisible()
  await expect(table.getByRole('row', { name: /Ravi/ })).toContainText('₹4,500')
  await w.clean()
  await page.getByRole('button', { name: 'View applicants' }).click()
  await expect(page).toHaveURL(/applicants/)
})

test('search, filter, sort and empty result', async ({ page }) => {
  await page.goto('/lender/applicants')
  const rows = page.locator('tbody tr')
  await expect(rows.first()).toContainText('Arjun')
  const all = await rows.count()
  await page.getByRole('button', { name: 'Applicant', exact: true }).click()
  await expect(rows.first()).not.toContainText('Arjun')
  await page.getByLabel('Category').selectOption('cab_driver')
  await expect(rows).toHaveCount(2)
  await page.getByLabel('Category').selectOption('')
  await page.getByLabel('Filter by name or ID').fill('rav')
  await expect(rows).toHaveCount(1)
  await page.reload()
  await expect(rows).toHaveCount(1) // the filter lives in the address
  await page.getByLabel('Filter by name or ID').fill('zzz')
  await expect(page.getByText('No applicants match')).toBeVisible()
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(rows).toHaveCount(all)
  await page.getByRole('button', { name: 'Maximum EMI' }).click()
  await page.getByRole('button', { name: 'Maximum EMI' }).click()
  await expect(rows.first()).toContainText('Fatima')
})

test('top search leads to an applicant, who can be switched', async ({ page }) => {
  await page.goto('/lender')
  await page.getByLabel('Search applicants').fill('ravi')
  await page.keyboard.press('Enter')
  await page.getByRole('link', { name: 'View profile of Ravi' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Ravi' })).toBeVisible()
  await page.getByRole('button', { name: /^Alerts, \d+ current/ }).click()
  await expect(page.getByRole('dialog', { name: 'Current alerts' })).toContainText('₹6,000')
  await page.keyboard.press('Escape')
  await page.getByLabel('Switch applicant').selectOption('meena')
  await expect(page.getByRole('heading', { level: 1, name: 'Meena' })).toBeVisible()
})

test('a missing applicant and a failed request show errors', async ({ page }) => {
  await page.goto('/lender/applicants/ghost')
  await expect(page.getByRole('alert')).toContainText("'ghost' was not found")
  let fail = true
  await page.route('**/api/v1/workers?**', (r) => (fail ? r.abort() : r.continue()))
  await page.goto('/lender')
  await expect(page.getByRole('alert')).toContainText('cannot be reached')
  fail = false
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByTestId('total-applicants')).toBeVisible()
})

test('menu works on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 })
  const w = watch(page)
  await page.goto('/lender')
  await expect(page.getByTestId('total-applicants')).toBeVisible()
  await w.clean()
  await page.getByRole('button', { name: 'Open menu' }).click()
  await page.getByRole('dialog', { name: 'Menu' }).getByRole('link', { name: 'Applicants' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByLabel('Filter by name or ID')).toBeVisible()
  await w.clean()
})
