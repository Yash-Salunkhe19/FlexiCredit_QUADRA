import { expect, test } from '@playwright/test'
import { watch } from './helpers'

test('entry offers both experiences', async ({ page }) => {
  const w = watch(page)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Gig Worker Application' })).toBeVisible()
  await expect(page.getByText('Financial intelligence for responsible lending.')).toBeVisible()
  await expect(page.getByText('not a sign-in')).toBeVisible()
  await w.clean()
  await page.getByRole('button', { name: 'Open dashboard' }).click()
  await expect(page).toHaveURL(/\/lender/)
})

test('worker profile is checked with the backend', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Demo profile').fill('nobody')
  await page.getByRole('button', { name: 'Open app' }).click()
  await expect(page.getByRole('alert')).toContainText('no demo profile called "nobody"')
  await page.getByLabel('Demo profile').fill('Ravi')
  await page.getByRole('button', { name: 'Open app' }).click()
  await expect(page).toHaveURL(/\/worker/)
})

test('an unreachable backend is reported', async ({ page }) => {
  await page.route('**/api/v1/**', (r) => r.abort())
  await page.goto('/')
  await page.getByRole('button', { name: 'Open app' }).click()
  await expect(page.getByRole('alert')).toContainText('cannot be reached')
})

test('entry fits a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  const w = watch(page)
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Open dashboard' })).toBeVisible()
  await w.clean()
})

test('unknown addresses are handled', async ({ page }) => {
  await page.goto('/nowhere')
  await expect(page.getByText('Page not found')).toBeVisible()
})
