import { expect, test } from '@playwright/test'
import { api, watch } from './helpers'

test('every profile is checked across the four labels', async ({ page }) => {
  const w = watch(page)
  const ids = (await api('/workers?limit=100')).items.map((x: any) => x.id)
  const result = await api('/fairness/check', { worker_ids: ids })
  await page.goto('/lender/fairness')
  await expect(page.getByTestId('fairness-checked')).toHaveText(String(result.profiles_checked))
  await expect(page.getByTestId('fairness-differences')).toHaveText(String(result.profiles_with_differences))
  await expect(page.getByText('does not certify the system as unbiased')).toBeVisible()
  await page.getByLabel('Profile', { exact: false }).and(page.locator('select')).selectOption('ravi')
  const row = page.getByRole('row', { name: /Maximum affordable EMI/ })
  await expect(row.getByRole('cell', { name: '₹4,500', exact: true })).toHaveCount(4)
  await expect(row).toContainText('Same result')
  await expect(page.getByRole('row', { name: /Severe month/ }).getByRole('cell', { name: '−₹10,300', exact: true })).toHaveCount(4)
  await expect(page.getByText(/\b(certified|bias-free|no bias)\b/i)).toHaveCount(0)
  await w.clean()
})

test('chosen profiles are sent, and none is refused', async ({ page }) => {
  await page.goto('/lender/fairness')
  await expect(page.getByTestId('fairness-checked')).toBeVisible()
  const boxes = page.getByRole('checkbox')
  for (const box of await boxes.all()) await box.uncheck()
  await expect(page.getByRole('button', { name: 'Run check' })).toBeDisabled()
  await page.getByRole('checkbox', { name: 'Imran' }).check()
  await page.getByRole('button', { name: 'Run check' }).click()
  await expect(page.getByTestId('fairness-checked')).toHaveText('1')
  await expect(page.getByText('No estimate for this profile')).toBeVisible()
})

test('a difference reported by the backend is shown, never hidden', async ({ page }) => {
  // The real engine finds none, so its reply is altered here to prove the screen would show one.
  await page.route('**/fairness/check', async (route) => {
    if (route.request().method() !== 'POST') return route.continue()
    const reply = await route.fetch()
    const body = await reply.json()
    const p = body.data.profiles[0]
    p.outcomes.cab_driver.maximum_affordable_emi = '1.00'
    p.consistent = false
    p.differences = [{ field: 'maximum_affordable_emi', values: Object.fromEntries(Object.entries<any>(p.outcomes).map(([k, v]) => [k, v.maximum_affordable_emi])) }]
    body.data.profiles_with_differences = 1
    await route.fulfill({ response: reply, json: body })
  })
  await page.goto('/lender/fairness')
  await expect(page.getByTestId('fairness-differences')).toHaveText('1')
  await expect(page.getByText('These results changed with the label')).toBeVisible()
  await expect(page.getByRole('row', { name: /Maximum affordable EMI/ })).toContainText('Differs')
})

test('on a phone each measure still says whether it changed', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/lender/fairness')
  await expect(page.getByRole('row', { name: /Maximum affordable EMI/ }).getByText('Same result').filter({ visible: true })).toHaveCount(1)
  await expect(page.getByText('₹0 under every label')).toBeVisible() // Arjun, the first profile
})

test('a failed check is reported and can be retried', async ({ page }) => {
  let fail = true
  await page.route('**/fairness/check', (r) => (fail ? r.abort() : r.continue()))
  await page.goto('/lender/fairness')
  await expect(page.getByRole('alert')).toContainText('cannot be reached')
  fail = false
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByTestId('fairness-checked')).toBeVisible()
})
