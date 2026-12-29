import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { api, asWorker, iso, reference, storeRepayment as stored, watch } from './helpers'

// One white pixel as PNG.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGP4DwABAQEAG7buVgAAAABJRU5ErkJggg==', 'base64')

test('a lender verifies only with independent evidence, and the worker sees the result', async ({ page }) => {
  const w = watch(page)
  const before = await Promise.all(['/affordability/ravi', '/income/ravi/analytics', '/workers/ravi/financial-profile'].map((p) => api(p)))
  const ref = reference()
  const r = await stored('ravi', { amount: '2222', upi_reference: ref, recipient_name: 'Flexi Finance', extracted: { amount: '2,222.00', upi_reference: '999999999999' } }, PNG)
  await page.goto('/lender')
  await page.getByRole('navigation').getByRole('link', { name: 'Payment Review' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Payment Review' })).toBeVisible()
  await page.getByLabel('Worker').selectOption('ravi')
  await page.getByLabel('Review status').selectOption('pending_review')
  await page.locator(`a[href="/lender/payments/${r.id}"]`).click()

  await expect(page.getByTestId('review-amount')).toHaveText('₹2,222')
  await expect(page.getByText('Read from the image, confirmed by the worker')).toHaveCount(1)
  await expect(page.getByText('Changed by the worker. The image was read as “999999999999”')).toBeVisible()
  await expect(page.getByText('Typed by the worker')).toHaveCount(2)
  const picture = page.getByRole('img', { name: /Receipt added by/ })
  await expect(picture).toBeVisible()
  expect(await picture.getAttribute('src'), 'never a public address').toMatch(/^blob:/)

  const button = page.getByRole('button', { name: 'Verify this repayment' })
  await button.click()
  for (const text of ['Choose what you checked the payment against.', 'Enter where it can be found again', 'Enter the reviewer’s name.', 'Confirm that you checked this yourself.']) await expect(page.getByText(text)).toBeVisible()
  await expect(page.getByRole('radio', { name: /screenshot|receipt/i })).toHaveCount(0)
  expect((await api(`/repayments/${r.id}`)).status).toBe('pending_review')

  await page.getByRole('radio', { name: /Our own account statement/ }).check()
  await page.getByLabel('Where you found it').fill('Statement of 21 December, line 4')
  await page.getByLabel('Reviewer’s name').fill('Asha')
  await page.getByRole('checkbox', { name: /I checked the amount/ }).check()
  await button.click()
  await expect(page.getByText('Checked against: our own account statement.')).toBeVisible()
  await expect(page.getByText('Unverified → Verified')).toBeVisible()
  await expect(page.getByText('not proof of identity')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Review', exact: true })).toHaveCount(0)
  expect(await api(`/repayments/${r.id}`, undefined, asWorker('ravi'))).toMatchObject({ status: 'verified', reviewer_name: 'Asha', possible_duplicates: null })
  expect(await Promise.all(['/affordability/ravi', '/income/ravi/analytics', '/workers/ravi/financial-profile'].map((p) => api(p)))).toEqual(before)
  await w.clean()
})

test('a rejection needs a reason, and a likely duplicate is pointed out', async ({ page }) => {
  const ref = reference()
  const first = await stored('suresh', { amount: '3100', upi_reference: ref })
  const second = await stored('meena', { amount: '3200', upi_reference: ref })
  await page.goto(`/lender/payments/${second.id}`)
  await expect(page.getByText('This may be a duplicate')).toBeVisible()
  await expect(page.locator(`a[href="/lender/payments/${first.id}"]`)).toBeVisible()
  await expect(page.getByText('No image was added.')).toBeVisible()
  await page.getByRole('radio', { name: /^Reject/ }).check()
  await page.getByLabel('Reviewer’s name').fill('Asha')
  await page.getByRole('button', { name: 'Reject this repayment' }).click()
  await expect(page.getByText('Enter a reason of at least 5 characters.')).toBeVisible()
  await page.getByRole('textbox', { name: 'Reason' }).fill('The same reference was used before')
  await page.getByRole('button', { name: 'Reject this repayment' }).click()
  await expect(page.getByText('Reason: The same reference was used before')).toBeVisible()
  await expect(page.getByText('Unverified → Rejected')).toBeVisible()
})

test('a decision on outdated details is refused with an explanation', async ({ page }) => {
  const r = await stored('meena', { amount: '4100' })
  await page.goto(`/lender/payments/${r.id}`)
  await expect(page.getByTestId('review-amount')).toHaveText('₹4,100')
  const form = new FormData()
  form.append('details', JSON.stringify({ amount: '4200', payment_date: iso(4), method: 'upi', details_confirmed: true, version: 1 }))
  expect((await fetch(`${process.env.VITE_API_BASE_URL}/api/v1/repayments/${r.id}`, { method: 'PUT', headers: asWorker('meena'), body: form })).status).toBe(200)
  await page.getByRole('radio', { name: /^Reject/ }).check()
  await page.getByRole('textbox', { name: 'Reason' }).fill('Amount is wrong')
  await page.getByLabel('Reviewer’s name').fill('Asha')
  await page.getByRole('button', { name: 'Reject this repayment' }).click()
  await expect(page.getByText('The decision was not saved')).toBeVisible()
  await expect(page.getByTestId('review-amount')).toHaveText('₹4,100')
  await page.getByRole('button', { name: 'Show the latest details' }).click()
  await expect(page.getByTestId('review-amount')).toHaveText('₹4,200')
  expect((await api(`/repayments/${r.id}`)).status).toBe('pending_review')
})

test('loading problems and empty results are shown plainly', async ({ page }) => {
  await page.route('**/api/v1/repayments?*', (r) => r.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ success: false, data: null, error: { code: 'database_unavailable', message: 'The database is not available.', details: [] } }) }))
  await page.goto('/lender/payments')
  await expect(page.getByRole('alert')).toContainText('The database is not available.')
  await page.unroute('**/api/v1/repayments?*')
  await page.goto('/lender/payments?worker=imran&status=rejected&from=20')
  await expect(page.getByText('No repayments match')).toBeVisible()
  await page.goto('/lender/payments/unknown')
  await expect(page.getByRole('alert')).toContainText('The repayment was not found.')
  const r = await stored('suresh', { amount: '3300' }, PNG)
  await page.route('**/evidence', (x) => x.abort())
  await page.goto(`/lender/payments/${r.id}`)
  await expect(page.getByRole('alert')).toContainText('cannot be reached', { timeout: 20_000 })
  await page.unroute('**/evidence')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('img', { name: /Receipt added by/ })).toBeVisible()
})

test('Payment Review fits every width and passes the accessibility checks', async ({ page }) => {
  test.setTimeout(120_000)
  const w = watch(page)
  const r = await stored('imran', { recipient_name: 'W'.repeat(110), notes: 'x'.repeat(400), upi_reference: `LONG${reference()}${reference()}` }, PNG)
  const found: string[] = []
  for (const path of ['', `/${r.id}`]) {
    await page.goto(`/lender/payments${path}`)
    await page.waitForLoadState('networkidle')
    await expect(path ? page.getByRole('heading', { name: 'Repayment reported by Imran' }) : page.getByRole('link', { name: /from Imran/ }).first()).toBeVisible()
    for (const width of [1440, 1366, 768, 360]) {
      await page.setViewportSize({ width, height: 800 })
      await w.clean()
      if (width !== 1366 && width !== 360) continue
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze()
      found.push(...violations.map((v) => `${path} ${width}: ${v.id} ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`))
    }
  }
  expect(found).toEqual([])
})
