import { expect, type Page, test } from '@playwright/test'
import { api, asWorkerApp, watch } from './helpers'

/** What a screen shows, so the two interfaces are compared with each other and not only with the backend. */
const text = async (page: Page, id: string) => (await page.getByTestId(id).innerText()).trim()
const rupees = (s: string) => s.match(/₹[\d,.]*\d/)?.[0]

/** The backend's reply to the last request a screen sent to this address. */
function replies(page: Page, path: string) {
  let last: any
  page.on('response', async (r) => { if (r.url().endsWith(path) && r.request().method() === 'POST' && r.ok()) last = (await r.json().catch(() => null))?.data ?? last })
  return () => last
}

for (const id of ['ravi', 'imran', 'fatima', 'meena', 'arjun', 'suresh', 'kavita']) {
  test(`both interfaces show the same finances for ${id}`, async ({ page }) => {
    const w = watch(page)
    await asWorkerApp(page, id)
    const { name } = await api(`/workers/${id}`)

    await page.goto(`/lender/applicants/${id}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(name)
    await expect(page.getByTestId('average')).toContainText('₹')
    const lender: Record<string, string> = {}
    for (const k of ['average', 'p25', 'expenses', 'existing-emi', 'buffer', 'max-emi']) lender[k] = await text(page, k)
    await page.getByRole('button', { name: 'Show table: Monthly net earnings' }).click()
    const months = (await page.getByRole('region', { name: 'Monthly net earnings' }).locator('tbody tr').allInnerTexts()).map(rupees)
    const cushion = page.getByTestId('resilience')
    await expect(cushion.or(page.getByText('not enough history to measure resilience'))).toBeVisible()
    lender.resilience = (await cushion.count()) ? await cushion.innerText() : 'none'
    await page.goto(`/lender/affordability/${id}`)
    await expect(page.getByTestId('proposed-emi')).toBeVisible()
    lender.proposed = await text(page, 'proposed-emi')
    lender.headroom = await text(page, 'headroom')

    await page.goto('/worker/income')
    await expect(page.getByTestId('income-average')).toHaveText(lender.average!)
    await expect(page.getByTestId('income-careful')).toHaveText(lender.p25!)
    await page.getByText('Show as a list').click()
    expect((await page.getByRole('list', { name: 'Month by month' }).getByRole('listitem').allInnerTexts()).map(rupees).reverse()).toEqual(months)

    await page.goto('/worker/readiness')
    if (lender['max-emi'] === '—') await expect(page.getByText('We cannot give a reliable estimate yet')).toBeVisible()
    else {
      await expect(page.getByTestId('ready-max-emi')).toHaveText(lender['max-emi']!)
      const steps = page.getByRole('list').filter({ hasText: 'Careful income estimate' }).getByRole('listitem')
      for (const [i, k] of ['p25', 'expenses', 'existing-emi', 'buffer'].entries()) await expect(steps.nth(i)).toContainText(lender[k]!)
      await expect(page.getByTestId('ready-planned')).toHaveText(lender.proposed!)
      const short = /^[-−]/.test(lender.headroom!)
      await expect(page.getByTestId('ready-left')).toHaveText(rupees(lender.headroom!)!)
      await expect(page.getByText(short ? 'Short by' : 'Left over after it', { exact: true })).toBeVisible()
    }
    await page.goto('/worker')
    if (lender['max-emi'] !== '—') await expect(page.getByTestId('home-max-emi')).toHaveText(lender['max-emi']!)
    await expect(page.getByTestId('home-emis')).toContainText(lender['existing-emi']!)
    await page.goto('/worker/insights')
    if (lender.resilience === 'none') await expect(page.getByText('No score is guessed in its place')).toBeVisible()
    else await expect(page.getByTestId('resilience')).toHaveText(lender.resilience)
    await w.clean()
  })
}

for (const id of ['ravi', 'fatima']) {
  test(`stress results and repayment options agree for ${id}`, async ({ page }) => {
    await asWorkerApp(page, id)
    const plan = replies(page, '/repayment/options')

    await page.goto(`/lender/stress/${id}`)
    const positions: Record<string, string> = {}
    for (const s of ['normal', 'lean', 'severe']) {
      await expect(page.getByTestId(`position-${s}`)).toBeVisible()
      positions[s] = await text(page, `position-${s}`)
    }
    await page.goto(`/lender/repayment/${id}`)
    await expect(page.getByTestId('plan-duration')).toContainText('months')
    const suggested = await text(page, 'plan-duration')
    const rows = await page.getByRole('region', { name: 'Durations compared' }).locator('tbody tr').allInnerTexts()
    const days = await page.locator('li').filter({ hasText: /^Day \d+/ }).allInnerTexts()
    // A reply is read a moment after the screen shows it, so wait for each one before comparing.
    await expect.poll(() => plan() !== undefined, 'the lender reply was read').toBe(true)
    const lenderPlan = plan()

    await page.goto('/worker/planner')
    await expect(page.getByTestId('plan-duration')).toHaveText(suggested)
    await expect.poll(() => plan() !== lenderPlan, 'the worker reply was read').toBe(true)
    expect(plan(), 'the engine returned the same plan to both').toEqual(lenderPlan)
    expect(rows).toHaveLength(4)
    for (const row of rows) {
      await page.getByRole('radio', { name: new RegExp(`^${row.match(/^\d+ months/)![0]}`) }).check()
      for (const shown of ['plan-emi', 'plan-total', 'plan-interest']) expect(row).toContain(await text(page, shown))
    }
    for (const day of days) {
      const option = page.getByRole('radio', { name: new RegExp(`^Day ${day.match(/\d+/)![0]} of the month`) }).locator('..')
      await expect(option).toContainText(rupees(day)!)
      if (day.includes('Suggested')) await expect(option).toContainText('Suggested')
    }
    // At the proposed EMI, the worker's month-by-month warnings are the lender's stress results.
    await page.getByRole('radio', { name: /^12 months/ }).check()
    for (const s of ['normal', 'lean', 'severe']) {
      await expect(page.getByTestId(`plan-${s}`)).toContainText(rupees(positions[s]!)!)
      await expect(page.getByTestId(`plan-${s}`)).toContainText(/^[-−]/.test(positions[s]!) ? 'short of' : 'left after')
    }
    await expect(page.getByText('No lender has agreed to them')).toBeVisible()
  })

  test(`the same what-if gives the same answer in both interfaces for ${id}`, async ({ page }) => {
    await asWorkerApp(page, id)
    const twin = replies(page, '/digital-twin/simulate')
    const stored = () => Promise.all([api(`/workers/${id}/financial-profile`), api(`/affordability/${id}`), api(`/stress-tests/${id}/comparison`)])
    const before = await stored()
    for (const [decrease, days, expense, lasting] of [['20', '0', '0', true], ['0', '4', '0', true], ['15', '3', '8000', false]] as const) {
      await page.goto(`/lender/twin/${id}`)
      await expect(page.getByTestId('twin-income')).toBeVisible()
      await page.getByRole('textbox', { name: 'Income decrease' }).fill(decrease)
      await page.getByRole('textbox', { name: 'Days without work' }).fill(days)
      await page.getByLabel('Unexpected expense, once (₹)').fill(expense)
      if (lasting) await page.getByRole('radio', { name: /Lasting change/ }).check()
      const done = page.waitForResponse((r) => r.url().endsWith('/digital-twin/simulate') && r.request().method() === 'POST')
      await page.getByRole('button', { name: 'Run simulation' }).click()
      await (await done).finished()
      await expect(page.getByRole('status').filter({ hasText: 'up to date' })).toHaveCount(1)
      const lender = Object.fromEntries(await Promise.all([['income', 'twin-income'], ['cash', 'twin-cash-flow'], ['savings', 'twin-savings'], ['emi', 'twin-max-emi']].map(async ([k, t]) => [k, (await text(page, t!)).replace('+', '')])))
      const fromLender = twin()

      await page.goto('/worker/simulator')
      await page.getByRole('textbox', { name: 'Lower income' }).fill(decrease)
      await page.getByRole('textbox', { name: 'Days without work in a month' }).fill(days)
      await page.getByLabel('Unexpected cost, once (₹)').fill(expense)
      if (!lasting) await page.getByRole('radio', { name: 'Just one month' }).check()
      for (const k of ['income', 'cash', 'savings', 'emi']) await expect(page.getByTestId(`then-${k}`), `${k} at ${decrease}%, ${days} days`).toHaveText(lender[k]!)
      await expect.poll(() => twin()).not.toBe(fromLender)
      // Before, after and the stress scenarios of both.
      await expect.poll(() => { const { current, simulated } = twin(); return { current, simulated } }).toEqual({ current: fromLender.current, simulated: fromLender.simulated })
    }
    expect(await stored(), 'nothing stored was changed').toEqual(before)
  })
}
