import { expect, type Page, test } from '@playwright/test'
import { api, asWorker, asWorkerApp, openWorker, watch } from './helpers'

const asks = (id: string) => (r: { url(): string; postData(): string | null }) => r.url().includes('/api/v1/') && (new RegExp(`[/=]${id}(\\b|$)`).test(r.url()) || !!r.postData()?.includes(`"${id}"`))

/** Holds every reply about one person until released. */
async function hold(page: Page, id: string) {
  let release = () => {}
  const held = new Promise<void>((r) => { release = r })
  await page.route('**/api/v1/**', async (route) => { if (asks(id)(route.request())) await held; await route.continue().catch(() => {}) })
  return release
}

for (const [section, testId] of [['applicants', 'max-emi'], ['affordability', 'max-emi'], ['stress', 'position-normal'], ['twin', 'twin-max-emi'], ['repayment', 'plan-limit']] as const) {
  test(`switching applicant while ${section} is loading never mixes two people`, async ({ page }) => {
    // What Fatima's screen looks like when nothing goes wrong.
    await page.goto(`/lender/${section}/fatima`)
    await expect(page.getByTestId(testId)).toContainText('₹')
    const expected = await page.getByTestId(testId).innerText()
    const release = await hold(page, 'ravi')
    await page.getByLabel('Switch applicant').selectOption('ravi')
    await expect(page).toHaveURL(/ravi$/)
    await expect(page.getByTestId(testId), 'the previous applicant is not left on screen').toHaveCount(0)
    await expect(page.locator('main').getByText('Fatima ·')).toHaveCount(0)
    await page.getByLabel('Switch applicant').selectOption('fatima')
    await expect(page.getByTestId(testId)).toHaveText(expected)
    release()
    await page.waitForLoadState('networkidle')
    await expect(page.getByTestId(testId), 'a late reply changes nothing').toHaveText(expected)
    // And the late figures belong to Ravi only.
    await page.getByLabel('Switch applicant').selectOption('ravi')
    await expect(page.getByTestId(testId)).toContainText('₹')
    await expect(page.getByTestId(testId)).not.toHaveText(expected)
  })
}

test('changing the worker profile never shows the previous person', async ({ page }) => {
  const [ravi, fatima] = await Promise.all(['ravi', 'fatima'].map((id) => api(`/affordability/${id}`)))
  expect(ravi.maximum_affordable_emi).not.toBe(fatima.maximum_affordable_emi)
  await openWorker(page, 'ravi')
  await expect(page.getByTestId('home-max-emi')).toHaveText('₹4,500')
  await page.goBack()
  let release = () => {}
  const held = new Promise<void>((r) => { release = r })
  await page.route('**/affordability/fatima', async (r) => { await held; await r.continue() })
  await page.getByLabel('Demo profile').fill('fatima')
  await page.getByRole('button', { name: 'Open app' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Fatima')
  await expect(page.locator('main')).not.toContainText('₹4,500')
  await expect(page.getByTestId('home-max-emi')).toHaveCount(0)
  release()
  await expect(page.getByTestId('home-max-emi')).toContainText('₹')
  await expect(page.locator('main')).not.toContainText('Ravi')
})

const FIGURES = /\/(affordability|income|stress-tests|digital-twin|repayment|transactions|alerts|recommendations|assessments)|financial-profile/
for (const [what, answer] of [['no connection', null], ['a server error', 500]] as const) {
  test(`with ${what}, no screen shows a made-up amount`, async ({ page }) => {
    test.setTimeout(120_000)
    await asWorkerApp(page)
    await page.route((u) => u.pathname.includes('/api/v1/') && FIGURES.test(u.pathname), (r) => (answer == null ? r.abort() : r.fulfill({ status: answer, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ success: false, data: null, error: { code: 'internal_error', message: 'Something failed', details: [] } }) })))
    for (const path of ['/worker', '/worker/income', '/worker/readiness', '/worker/simulator?less=20', '/worker/planner', '/worker/insights', ...['applicants', 'income', 'affordability', 'stress', 'twin', 'repayment'].map((s) => `/lender/${s}/ravi`)]) {
      await page.goto(path)
      await expect(page.locator('main').getByRole('alert').first(), path).toBeVisible()
      await expect(page.locator('main').getByRole('status').filter({ hasText: 'Loading' }), path).toHaveCount(0)
      const shown = await page.locator('main').innerText()
      expect(shown.match(/₹[\d,.]*\d/g) ?? [], `${path} shows an amount although nothing was loaded`).toEqual([])
    }
  })
}

test('the bell says when alerts could not be loaded, and shows none only when there are none', async ({ page }) => {
  await asWorkerApp(page, 'fatima')
  await page.goto('/worker')
  await expect(page.getByRole('link', { name: 'Alerts: 0' })).toBeVisible()
  await page.goto('/lender/income/fatima')
  await page.getByRole('button', { name: 'Alerts', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Current alerts' })).toContainText(/no .*alerts/i)
  await page.route('**/alerts/**', (r) => r.abort())
  await page.goto('/worker')
  await expect(page.getByRole('link', { name: 'Alerts could not be loaded' })).toBeVisible()
  await page.goto('/lender/income/fatima')
  await expect(page.getByRole('button', { name: 'Alerts, could not be loaded' })).toBeVisible()
})

test('a failed assessment is not blamed on the next applicant', async ({ page }) => {
  await page.route('**/api/v1/assessments', (r) => (r.request().method() === 'POST' ? r.abort() : r.continue()))
  await page.goto('/lender/explainability/ravi')
  await page.getByRole('button', { name: 'Run new assessment' }).click()
  await expect(page.getByRole('alert')).toContainText('cannot be reached')
  await page.getByLabel('Switch applicant').selectOption('fatima')
  await expect(page.locator('main').getByText('Fatima ·')).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('refreshing and moving back and forth keep the right person and section', async ({ page }) => {
  const w = watch(page)
  await asWorkerApp(page, 'kavita')
  await page.goto('/worker')
  for (let i = 0; i < 3; i++) for (const name of ['Income', 'Simulator', 'Insights', 'Profile', 'Home']) await page.getByRole('navigation').getByRole('link', { name, exact: true }).click()
  await page.getByRole('navigation').getByRole('link', { name: 'Profile', exact: true }).click()
  await page.reload()
  await expect(page.getByText('Demo ID: kavita')).toBeVisible()
  await page.goto('/lender/income/arjun')
  await page.getByRole('navigation').getByRole('link', { name: 'Stress Testing' }).click()
  await expect(page).toHaveURL(/stress\/arjun/)
  await page.reload()
  await expect(page.locator('main').getByText('Arjun ·')).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(/income\/arjun/)
  await page.goto('/worker/profile')
  await expect(page.getByText('Demo ID: kavita'), 'the lender’s choice does not change the worker’s app').toBeVisible()
  await w.clean()
})

test('the two roles stay apart within the demo', async ({ page }) => {
  await asWorkerApp(page, 'ravi')
  for (const path of ['', '/income', '/insights', '/profile']) {
    await page.goto(`/worker${path}`)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.locator('a[href^="/lender"]')).toHaveCount(0)
    await expect(page.getByText(/Applicants|Fairness Lab|Switch applicant/)).toHaveCount(0)
  }
  // The backend refuses the lender's views and other people's records to a worker.
  for (const path of ['/workers', '/assessments?worker_id=fatima', '/workers/fatima/financial-profile', '/income/fatima/analytics', '/affordability/fatima/resilience', '/stress-tests/fatima/comparison', '/transactions/cleaning-summary?worker_id=fatima']) await expect(api(path, undefined, asWorker('ravi')), path).rejects.toThrow('forbidden')
  for (const [path, body] of [['/repayment/options', { worker_id: 'fatima' }], ['/fairness/check', { worker_ids: ['ravi'] }], ['/assessments', { worker_id: 'fatima' }]] as const) await expect(api(path, body, asWorker('ravi')), path).rejects.toThrow('forbidden')
  // Known limit, documented: the id is only a header, so whoever states another id is believed.
  expect((await api('/workers/fatima', undefined, asWorker('fatima'))).name).toBe('Fatima')
})

test('a remembered profile that no longer exists leads back to the start', async ({ page }) => {
  await asWorkerApp(page, 'nobody')
  await page.goto('/worker/income')
  await expect(page.getByLabel('Demo profile')).toBeVisible()
  await page.goto('/lender/affordability/nobody')
  await expect(page.getByRole('alert').first()).toContainText('not found')
  await expect(page.locator('main')).not.toContainText('₹')
})
