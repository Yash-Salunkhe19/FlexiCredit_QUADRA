import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { readdirSync, readFileSync } from 'node:fs'
import { PASSCODE } from '../playwright.access.config'
import { watch } from './helpers'

const API = process.env.VITE_API_BASE_URL!
const box = (page: Page) => page.getByLabel('Demo passcode')

async function enter(page: Page, code = PASSCODE) {
  await box(page).fill(code)
  await page.getByRole('button', { name: 'Continue' }).click()
}

test('a direct link asks for the passcode first, then opens the page that was asked for', async ({ page }) => {
  const w = watch(page)
  const asked: string[] = []
  page.on('request', (r) => { if (r.url().startsWith(API)) asked.push(new URL(r.url()).pathname) })
  await page.goto('/lender/stress/ravi')
  await expect(page.getByRole('heading', { name: 'Welcome to the FlexiCredit demo' })).toBeVisible()
  await expect(page).toHaveTitle('Demo access · FlexiCredit')
  expect([...new Set(asked)], 'nothing but the public health check').toEqual(['/api/v1/health'])
  await expect(page.getByText('₹')).toHaveCount(0)

  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByRole('alert')).toHaveText('Enter the demo passcode.')
  for (const wrong of ['wrong', `${PASSCODE}x`, 'पासकोड']) {
    await enter(page, wrong)
    await expect(page.getByRole('alert')).toHaveText('That passcode is not correct.')
    await expect(box(page)).toBeFocused()
  }
  await enter(page)
  await expect(page.getByTestId('position-lean')).toHaveText('−₹2,800')
  await expect(page).toHaveURL(/\/lender\/stress\/ravi$/)
  await w.clean()
})

test('both applications work, and every address can be reloaded', async ({ page }) => {
  test.setTimeout(120_000)
  const w = watch(page)
  await page.goto('/')
  await enter(page)
  await page.getByRole('button', { name: 'Open app' }).click()
  await page.getByRole('banner').getByRole('combobox').selectOption('en')
  await expect(page.getByTestId('home-max-emi')).toHaveText('₹4,500')
  for (const [path, id, text] of [
    ['/worker', 'home-max-emi', '₹4,500'], ['/worker/income', 'income-careful', '₹25,500'], ['/worker/readiness', 'ready-left', '₹700'],
    ['/worker/simulator?less=20', 'then-income', '₹23,200'], ['/worker/planner', 'plan-emi', '₹3,800'], ['/worker/insights', 'resilience', '26.4'], ['/worker/profile', 'profile-records', '173'],
    ['/lender', 'total-applicants', '7'], ['/lender/applicants/ravi', 'average', '₹29,000'], ['/lender/income/ravi', 'p25', '₹25,500'], ['/lender/affordability/ravi', 'headroom', '₹700'],
    ['/lender/stress/ravi', 'position-severe', '−₹10,300'], ['/lender/twin/ravi', 'twin-max-emi', '₹4,500'], ['/lender/repayment/ravi', 'plan-duration', '12 months'], ['/lender/fairness', 'fairness-checked', '7'],
  ] as const) {
    await page.goto(path)
    await expect(page.getByTestId(id).first(), path).toContainText(text)
  }
  await page.reload()
  await expect(page.getByTestId('fairness-checked')).toContainText('7')
  await w.clean()
})

test('the passcode stays in this tab, travels only in the header, and leaving removes it', async ({ page, context, browser }) => {
  await page.goto('/')
  const sent: { url: string; auth?: string }[] = []
  page.on('request', (r) => { if (r.method() !== 'OPTIONS') sent.push({ url: r.url(), auth: r.headers().authorization }) })
  await enter(page)
  await page.getByRole('button', { name: 'Open dashboard' }).click()
  await expect(page.getByTestId('total-applicants')).toContainText('7')
  const calls = sent.filter((r) => r.url.startsWith(API))
  expect(calls.length).toBeGreaterThan(3)
  // The public wake-up check is the only request that goes without it.
  expect(calls.filter((r) => r.auth !== `Bearer ${PASSCODE}`).map((r) => r.url).filter((url) => url !== `${API}/api/v1/health`)).toEqual([])
  expect(sent.filter((r) => !r.url.startsWith(API) && r.auth), 'never sent to the website itself').toEqual([])
  expect(sent.some((r) => r.url.includes(PASSCODE))).toBe(false)
  expect(await context.cookies()).toEqual([])
  expect(await page.evaluate(() => localStorage.length)).toBe(0)
  expect(await page.evaluate(() => sessionStorage.getItem('flexicredit.passcode'))).toBe(PASSCODE)

  const other = await browser.newPage()
  await other.goto('/lender')
  await expect(box(other), 'another visitor is asked again').toBeVisible()
  await other.close()

  await page.getByRole('link', { name: 'Switch view' }).click()
  await page.getByRole('button', { name: 'Leave demo' }).click()
  await expect(box(page)).toBeVisible()
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0)
  await page.goBack()
  await expect(box(page), 'going back shows nothing').toBeVisible()
  await expect(page.getByTestId('total-applicants')).toHaveCount(0)
})

test('a passcode that stops working brings the access screen back', async ({ page }) => {
  await page.goto('/lender')
  await enter(page)
  await expect(page.getByTestId('total-applicants')).toContainText('7')
  await page.evaluate(() => sessionStorage.setItem('flexicredit.passcode', 'a-passcode-that-was-changed'))
  await page.getByRole('navigation').getByRole('link', { name: 'Fairness Lab' }).click()
  await expect(page.getByRole('alert')).toHaveText('That passcode is no longer accepted. Enter the current one.')
  await enter(page)
  await expect(page.getByTestId('fairness-checked')).toContainText('7')
})

test('a sleeping or unreachable service is explained, and works once it answers', async ({ page }) => {
  let asleep = true
  await page.route(`${API}/api/v1/**`, async (r) => {
    if (!asleep) return r.continue()
    if (r.request().url().endsWith('/health')) return // no answer yet
    await r.abort()
  })
  await page.goto('/')
  await expect(page.getByRole('status')).toContainText('Waking it can take about a minute')
  await enter(page)
  await expect(page.getByRole('alert')).toContainText('It may still be starting')
  asleep = false
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByRole('button', { name: 'Open dashboard' })).toBeVisible()
})

test('the access screen is accessible and fits every width', async ({ page }) => {
  const w = watch(page)
  await page.goto('/')
  await enter(page, 'wrong')
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(box(page)).toHaveAccessibleDescription('That passcode is not correct.')
  for (const width of [360, 375, 390, 768, 1366, 1440]) {
    await page.setViewportSize({ width, height: 800 })
    await w.clean()
    expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze()).violations.map((v) => v.id), `${width}px`).toEqual([])
  }
})

test('the published files and the closed doors give nothing away', async () => {
  const files = readdirSync('node_modules/.e2e-access-dist', { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
  expect(files.length).toBeGreaterThan(3)
  for (const f of files) expect(readFileSync(`${f.parentPath}/${f.name}`).includes(PASSCODE), f.name).toBe(false)
  for (const path of ['/docs', '/redoc', '/api/v1/openapi.json', '/api/v1/workers', '/api/v1/health/database'])
    expect((await fetch(API + path, { headers: { 'X-Demo-Role': 'lender' } })).status, path).toBe(401)
})
