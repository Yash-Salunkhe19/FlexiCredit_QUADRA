import { expect, type Page, test } from '@playwright/test'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { PASSCODE } from '../playwright.access.config'
import { iso, reference, watch } from './helpers'

const API = process.env.VITE_API_BASE_URL!
const BUILD = 'node_modules/.e2e-android-dist'
const box = (page: Page) => page.getByLabel('Demo passcode')
const bearer = { Authorization: `Bearer ${PASSCODE}` }

async function enter(page: Page, code = PASSCODE) {
  await box(page).fill(code)
  await page.getByRole('button', { name: 'Continue' }).click()
}
/** Capacitor recognises Android by this object, which its web view adds to the page. */
const asAndroid = (page: Page) => page.addInitScript(() => { Object.assign(window, { androidBridge: { postMessage() {} } }) })

test.use({ viewport: { width: 390, height: 844 } })

test('the app asks for the passcode, then opens the Worker App for Ravi in his language', async ({ page }) => {
  await asAndroid(page)
  const w = watch(page)
  const asked: string[] = []
  page.on('request', (r) => { if (r.url().startsWith(API)) asked.push(new URL(r.url()).pathname) })
  await page.goto('/')
  await expect(box(page)).toBeVisible()
  await enter(page, 'wrong')
  await expect(page.getByRole('alert')).toHaveText('That passcode is not correct.')
  expect(asked.filter((p) => p.includes('/workers')), 'no profile is asked for before the passcode is accepted').toEqual([])
  await enter(page)
  await expect(page).toHaveURL(/\/worker$/)
  await expect(page.getByTestId('home-max-emi')).toHaveText('₹4,500')
  const ravi = (await (await fetch(`${API}/api/v1/workers/ravi`, { headers: { ...bearer, 'X-Demo-Role': 'lender' } })).json()).data
  expect(await page.evaluate(() => [sessionStorage.getItem('flexicredit.workerId'), sessionStorage.getItem('flexicredit.language')])).toEqual(['ravi', ravi.preferred_language])
  await page.getByRole('banner').getByRole('combobox').selectOption('en')
  await page.getByRole('link', { name: 'Profile' }).click()
  await expect(page.getByTestId('profile-records')).toContainText('173')
  await expect(page.getByRole('link', { name: 'Choose another demo profile' }), 'there is nothing to choose in the app').toHaveCount(0)
  await w.clean()
})

test('starting shows progress, explains a failure and can be tried again', async ({ page }) => {
  await asAndroid(page)
  let mode: 'wait' | 'fail' | 'work' = 'wait'
  let release = () => {}
  await page.route('**/api/v1/workers/ravi', async (r) => {
    if (mode === 'wait') await new Promise<void>((done) => { release = done })
    await (mode === 'work' ? r.continue() : r.abort()).catch(() => {})
  })
  await page.goto('/')
  await enter(page)
  await expect(page.getByRole('status')).toContainText('Opening your app')
  mode = 'fail'
  release()
  await expect(page.getByRole('alert')).toContainText('The app could not be opened')
  expect(await page.evaluate(() => sessionStorage.getItem('flexicredit.workerId'))).toBeNull()
  mode = 'work'
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByTestId('home-max-emi')).toHaveText('₹4,500')
})

test('a receipt is read with the bundled files only, and stored', async ({ page, context }) => {
  test.setTimeout(120_000)
  await asAndroid(page)
  const other = await context.newPage()
  await other.setViewportSize({ width: 720, height: 1000 })
  const ref = reference()
  await other.setContent(`<body style="margin:0;padding:40px;font:30px Arial"><p>SAMPLE RECEIPT</p><h1 style="font-size:84px;font-weight:400">₹3,850</h1><p>Completed</p><p>UPI transaction ID<br>${ref}</p>`)
  const buffer = await other.screenshot()
  await other.close()
  await page.goto('/')
  await enter(page)
  await expect(page.getByTestId('home-max-emi')).toBeVisible()
  await page.getByRole('banner').getByRole('combobox').selectOption('en')
  const requests: string[] = []
  page.on('request', (r) => requests.push(r.url()))
  await page.getByRole('link', { name: 'Open My Repayments' }).click()
  await page.getByRole('link', { name: 'Add a repayment' }).click()
  await page.locator('input[type=file]').setInputFiles({ name: 'receipt.png', mimeType: 'image/png', buffer })
  await page.getByRole('button', { name: 'Read details from the image' }).click()
  await expect(page.getByLabel('Amount paid (₹)')).toHaveValue('3850', { timeout: 90_000 })
  await page.getByLabel('Payment date').fill(iso(2))
  await page.getByRole('button', { name: 'Check before sending' }).click()
  await page.getByLabel(/I have checked these details/).check()
  const sent = page.waitForResponse((r) => r.request().method() === 'POST' && r.url() === `${API}/api/v1/repayments`)
  await page.getByRole('button', { name: 'Send for review' }).click()
  expect((await (await sent).json()).data.status).toBe('pending_review')
  expect(requests.some((u) => u.endsWith('/eng.traineddata'))).toBe(true)
  const site = new URL(page.url()).origin
  expect(requests.filter((u) => ![site, API].some((o) => u.startsWith(o)) && !/^(blob|data):/.test(u)), 'nothing from another site').toEqual([])
})

test('in an ordinary browser the same files still show the landing page and the Lender Dashboard', async ({ page }) => {
  await page.goto('/')
  await enter(page)
  await expect(page.getByLabel('Demo profile')).toHaveValue('ravi')
  await page.getByRole('button', { name: 'Open dashboard' }).click()
  await expect(page.getByTestId('total-applicants')).toContainText('7')
})

test('the build holds the reading files unpacked and no passcode', async () => {
  const files = readdirSync(BUILD, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => `${f.parentPath}/${f.name}`)
  // Android's packaging unpacks .gz files and renames them, so the app must not depend on one.
  expect(files.filter((f) => f.endsWith('.gz'))).toEqual([])
  for (const name of ['eng.traineddata', 'worker.min.js', 'tesseract-core-simd-lstm.wasm.js']) expect(files.some((f) => f.endsWith(name)), name).toBe(true)
  for (const f of files) expect(readFileSync(f).includes(PASSCODE), f).toBe(false)
  expect(existsSync(`${BUILD}/index.html`)).toBe(true)
})
