import { expect, type Page, test } from '@playwright/test'
import { watch } from './helpers'

/**
 * The full demonstration, as one person would click through it. The agreed amounts for Ravi are written out here on
 * purpose: they are what the engine must keep returning. The application itself contains none of them.
 */
const RAVI = { average: '₹29,000', p25: '₹25,500', essentials: '₹15,000', existing: '₹3,500', buffer: '₹2,500', maximum: '₹4,500', proposed: '₹3,800', headroom: '₹700' }
const STRESS = { normal: '+₹4,200', lean: '−₹2,800', severe: '−₹10,300' }
const figures = async (page: Page) => ((await page.locator('main').innerText()).match(/₹[\d,.]*\d/g) ?? []).sort()

test('demonstration: Ravi in the Worker App, then the same Ravi in the Lender Dashboard', async ({ page }) => {
  test.setTimeout(240_000)
  page.setDefaultTimeout(20_000)
  const w = watch(page)
  const shows = async (values: Record<string, string>) => { for (const [id, value] of Object.entries(values)) await expect(page.getByTestId(id), id).toHaveText(value) }
  const tab = (name: string) => page.getByRole('navigation').getByRole('link', { name, exact: true })
  let simulated: Record<string, string> = {}

  await test.step('A1 open the application and choose Ravi in the Worker App', async () => {
    await page.goto('/')
    await page.getByLabel('Demo profile').fill('ravi')
    await page.getByRole('button', { name: 'Open app' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Ravi')
    // The app opens in the profile's own language, which is Hindi for Ravi.
    await expect(page.locator('html')).toHaveAttribute('lang', 'hi')
    await page.getByRole('banner').getByRole('combobox').selectOption('en')
  })
  await test.step('A2 Home and financial overview', async () => {
    await shows({ 'home-expenses': RAVI.essentials, 'home-emis': RAVI.existing, 'home-average': RAVI.average, 'home-careful': RAVI.p25, 'home-max-emi': RAVI.maximum, 'home-planned': RAVI.proposed, 'home-left': RAVI.headroom })
  })
  await test.step('A3 My Income: trend and careful estimate', async () => {
    await tab('Income').click()
    await expect(page.getByRole('img', { name: /₹41,500/ })).toBeVisible()
    await shows({ 'income-average': RAVI.average, 'income-careful': RAVI.p25, 'income-min': '₹18,500', 'income-max': '₹41,500' })
  })
  await test.step('A4 Readiness: how the maximum is worked out', async () => {
    await tab('Home').click()
    await page.getByRole('link', { name: 'See how this is worked out' }).click()
    await shows({ 'ready-max-emi': RAVI.maximum, 'ready-planned': RAVI.proposed, 'ready-left': RAVI.headroom })
    const steps = page.getByRole('list').filter({ hasText: 'Careful income estimate' }).getByRole('listitem')
    for (const [i, amount] of [RAVI.p25, RAVI.essentials, RAVI.existing, RAVI.buffer, RAVI.maximum].entries()) await expect(steps.nth(i)).toContainText(amount)
  })
  await test.step('A5 Digital Twin: lower income and days without work', async () => {
    await tab('Simulator').click()
    await page.getByRole('textbox', { name: 'Lower income' }).fill('20')
    await page.getByRole('textbox', { name: 'Days without work in a month' }).fill('3')
    await expect(page.getByText('3 days without work', { exact: false }).first()).toBeVisible()
    await expect(page.getByTestId('now-income')).toHaveText(RAVI.average)
    await expect(page.getByTestId('now-emi')).toHaveText(RAVI.maximum)
    // 80% of the income on 23 of 26 working days, rounded by the engine.
    await expect(page.getByTestId('then-income')).toHaveText('₹20,523.08')
    simulated = Object.fromEntries(await Promise.all(['income', 'cash', 'savings', 'emi'].map(async (k) => [k, await page.getByTestId(`then-${k}`).innerText()])))
    expect(simulated.emi).toBe('₹0')
    await expect(page.getByRole('img', { name: /₹29,000 and ₹20,523/ })).toBeVisible()
  })
  await test.step('A6 Repayment Planner', async () => {
    await page.getByRole('link', { name: 'Compare repayment options' }).click()
    await shows({ 'plan-emi': RAVI.proposed, 'plan-duration': '12 months' })
    await page.getByRole('radio', { name: /^24 months/ }).check()
    await expect(page.getByTestId('plan-duration')).toHaveText('24 months')
    await expect(page.getByTestId('plan-emi')).not.toHaveText(RAVI.proposed)
    await page.getByRole('radio', { name: /^12 months/ }).check()
    for (const [name, amount] of Object.entries(STRESS)) await expect(page.getByTestId(`plan-${name}`)).toContainText(amount.slice(1))
    await expect(page.getByText('No lender has agreed to them')).toBeVisible()
  })
  await test.step('A7 Insights', async () => {
    await tab('Insights').click()
    await expect(page.getByText('Savings are low')).toBeVisible()
    await expect(page.getByText('Keep any new EMI at or below ₹4,500.')).toBeVisible()
    await expect(page.getByTestId('resilience')).toBeVisible()
  })
  await test.step('A8 another language, the same amounts', async () => {
    const english = await figures(page)
    for (const language of ['hi', 'mr']) {
      await page.getByRole('banner').getByRole('combobox').selectOption(language)
      await expect(page.locator('html')).toHaveAttribute('lang', language)
      await expect.poll(() => figures(page)).toEqual(english)
    }
    await page.getByRole('banner').getByRole('combobox').selectOption('en')
  })

  await test.step('B1 switch to the Lender Dashboard and select Ravi', async () => {
    await tab('Profile').click()
    await page.getByRole('link', { name: 'Choose another demo profile' }).click()
    await page.getByRole('button', { name: 'Open dashboard' }).click()
    await page.getByRole('navigation').getByRole('link', { name: 'Applicants' }).click()
    await page.getByRole('link', { name: 'Ravi', exact: true }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Ravi' })).toBeVisible()
    await shows({ average: RAVI.average, p25: RAVI.p25, expenses: RAVI.essentials, 'existing-emi': RAVI.existing, buffer: RAVI.buffer, 'max-emi': RAVI.maximum })
  })
  await test.step('B2 Income Intelligence', async () => {
    await tab('Income Intelligence').click()
    await shows({ average: RAVI.average, p25: RAVI.p25 })
  })
  await test.step('B3 Affordability Assessment', async () => {
    await tab('Affordability Assessment').click()
    await shows({ 'max-emi': RAVI.maximum, 'proposed-emi': RAVI.proposed, headroom: RAVI.headroom })
  })
  await test.step('B4 Stress Testing', async () => {
    await tab('Stress Testing').click()
    await shows({ 'position-normal': STRESS.normal, 'position-lean': STRESS.lean, 'position-severe': STRESS.severe })
    await expect(page.getByText('does not by itself mean a missed payment or default').first()).toBeVisible()
  })
  await test.step('B5 the same Digital Twin scenario gives the worker’s results', async () => {
    await tab('Financial Digital Twin').click()
    await expect(page.getByTestId('twin-income')).toHaveText(RAVI.average)
    await page.getByRole('textbox', { name: 'Income decrease' }).fill('20')
    await page.getByRole('textbox', { name: 'Days without work' }).fill('3')
    await page.getByRole('radio', { name: /Lasting change/ }).check()
    await page.getByRole('button', { name: 'Run simulation' }).click()
    for (const [k, id] of [['income', 'twin-income'], ['savings', 'twin-savings'], ['emi', 'twin-max-emi']] as const) await expect(page.getByTestId(id)).toHaveText(simulated[k]!)
    await expect.poll(async () => (await page.getByTestId('twin-cash-flow').innerText()).replace('+', '')).toBe(simulated.cash)
  })
  await test.step('B6 Explainability', async () => {
    await tab('Explainability').click()
    await expect(page.getByRole('region', { name: 'Income sources used' })).toBeVisible()
    await expect(page.locator('main')).toContainText('Conditional')
    await expect(page.locator('main')).toContainText('It supports a decision and does not make one')
    await expect(page.locator('main')).not.toContainText(/\b(approved|rejected|guaranteed)\b/i)
  })
  await test.step('B7 Fairness Lab', async () => {
    await tab('Fairness Lab').click()
    await expect(page.getByTestId('fairness-checked')).toHaveText('7')
    await expect(page.getByTestId('fairness-differences')).toHaveText('0')
    await expect(page.getByText('does not certify the system as unbiased')).toBeVisible()
  })
  await w.clean()
})

test('the agreed amounts come from the backend and are not written into the application', async ({ page }) => {
  // Shift every amount the backend returns by one rupee: each figure on screen must follow.
  await page.route('**/api/v1/affordability/ravi', async (route) => {
    if (route.request().method() !== 'GET') return route.continue()
    const reply = await route.fetch()
    const body = await reply.json()
    for (const [k, v] of Object.entries(body.data)) if (typeof v === 'string' && /^\d+\.\d\d$/.test(v)) body.data[k] = `${Number(v) + 1}.00`
    await route.fulfill({ response: reply, json: body })
  })
  await page.goto('/lender/affordability/ravi')
  for (const [id, value] of [['max-emi', '₹4,501'], ['proposed-emi', '₹3,801'], ['headroom', '₹701']] as const) await expect(page.getByTestId(id)).toHaveText(value)
})
