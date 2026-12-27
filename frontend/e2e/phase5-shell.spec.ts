import { expect, test } from '@playwright/test'
import { api, asWorker, asWorkerApp, openWorker, watch } from './helpers'

test('bottom navigation reaches all five sections', async ({ page }) => {
  const w = watch(page)
  await asWorkerApp(page)
  await page.goto('/worker')
  const menu = page.getByRole('navigation', { name: 'Main menu' })
  await expect(menu.getByRole('link')).toHaveText(['Home', 'Income', 'Simulator', 'Insights', 'Profile'])
  for (const [name, path] of [['Income', 'income'], ['Simulator', 'simulator'], ['Insights', 'insights'], ['Profile', 'profile'], ['Home', '']] as const) {
    await menu.getByRole('link', { name }).click()
    await expect(page).toHaveURL(new RegExp(`/worker${path && `/${path}`}$`))
    await expect(menu.getByRole('link', { name })).toHaveAttribute('aria-current', 'page')
    await expect(menu.locator('[aria-current=page]')).toHaveCount(1)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  }
  await w.clean()
})

test('the app needs a chosen profile, and opens in that worker’s language', async ({ page }) => {
  await page.goto('/worker/income')
  await expect(page.getByLabel('Demo profile')).toBeVisible()
  await openWorker(page, 'ravi')
  const { preferred_language } = await api('/workers/ravi')
  await expect(page.locator('html')).toHaveAttribute('lang', preferred_language)
  await page.getByRole('combobox').selectOption('en')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await page.reload()
  await expect(page.getByRole('link', { name: 'Home', exact: true })).toBeVisible()
})

test('a worker only ever asks for, and receives, their own records', async ({ page }) => {
  const seen: { path: string; role?: string; id?: string }[] = []
  page.on('request', (r) => {
    if (r.url().includes('/api/v1/') && r.method() !== 'OPTIONS') seen.push({ path: new URL(r.url()).pathname + new URL(r.url()).search, role: r.headers()['x-demo-role'], id: r.headers()['x-demo-worker-id'] })
  })
  await asWorkerApp(page, 'meena')
  for (const path of ['', '/income', '/simulator', '/insights', '/profile', '/readiness', '/planner']) {
    await page.goto(`/worker${path}`)
    await page.waitForLoadState('networkidle')
  }
  expect(seen.length).toBeGreaterThan(5)
  for (const r of seen) {
    expect(r).toMatchObject({ role: 'worker', id: 'meena' })
    expect(r.path).not.toMatch(/\/workers(\?|$)|ravi|fatima|arjun|imran|kavita|suresh/)
  }
  // The backend enforces it too, whatever the screen asks for.
  await expect(api('/workers', undefined, asWorker('meena'))).rejects.toThrow('forbidden')
  for (const path of ['/workers/ravi', '/affordability/ravi', '/alerts/ravi', '/recommendations/ravi', '/transactions?worker_id=ravi']) await expect(api(path, undefined, asWorker('meena')), path).rejects.toThrow('forbidden')
  await expect(api('/digital-twin/simulate', { worker_id: 'ravi' }, asWorker('meena'))).rejects.toThrow('forbidden')
})

test('service failure is explained and can be retried', async ({ page }) => {
  let fail = true
  await page.route('**/api/v1/workers/ravi', (r) => (fail ? r.abort() : r.continue()))
  await asWorkerApp(page)
  await page.goto('/worker')
  await expect(page.getByRole('alert')).toContainText('cannot be reached')
  fail = false
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('navigation', { name: 'Main menu' })).toBeVisible()
})
