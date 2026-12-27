import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { asWorkerApp } from './helpers'

const LENDER = ['', 'applicants', 'applicants/ravi', 'income/ravi', 'affordability/ravi', 'stress/ravi', 'twin/ravi', 'repayment/ravi', 'explainability/ravi', 'fairness', 'stress', 'applicants/imran']
const WORKER = ['', '/readiness', '/income', '/simulator?less=20', '/planner', '/insights', '/profile']

async function ready(page: Page, path: string) {
  await page.goto(path)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.waitForLoadState('networkidle')
  await expect(page.locator('main [role=status]').filter({ hasText: /Loading/ })).toHaveCount(0)
  // Figures fade while they are recalculated; judge the finished screen.
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('.transition-opacity')].every((e) => getComputedStyle(e).opacity === '1'))).toBe(true)
}

/** WCAG 2.2 A and AA, plus the usual best practices for landmarks and headings. */
async function audit(page: Page, where: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze()
  return violations.map((v) => `${where}: ${v.id} (${v.impact}) ${v.nodes.slice(0, 3).map((n) => `${n.target.join(' ')} — ${n.failureSummary?.split('\n')[1]?.trim() ?? ''}`).join(' | ')}`)
}

for (const [size, width] of [['phone', 375], ['desktop', 1366]] as const) {
  test(`the entry screen and Lender Dashboard have no detectable accessibility problems on a ${size}`, async ({ page }) => {
    test.setTimeout(180_000)
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/')
    const found = await audit(page, 'entry')
    for (const path of LENDER) {
      await ready(page, `/lender/${path}`)
      found.push(...(await audit(page, `/lender/${path}`)))
    }
    expect(found).toEqual([])
  })

  for (const language of ['en', 'hi', 'mr']) {
    test(`the Gig Worker app has no detectable accessibility problems on a ${size} in ${language}`, async ({ page }) => {
      test.setTimeout(180_000)
      await page.setViewportSize({ width, height: 800 })
      await asWorkerApp(page, 'ravi', language)
      const found: string[] = []
      for (const path of WORKER) {
        await ready(page, `/worker${path}`)
        found.push(...(await audit(page, `/worker${path}`)))
      }
      expect(found).toEqual([])
    })
  }
}

test('the open menu, alerts and an input error have no detectable problems', async ({ page }) => {
  await ready(page, '/lender/twin/ravi')
  await page.getByRole('textbox', { name: 'Income decrease' }).fill('abc')
  await page.getByRole('button', { name: 'Run simulation' }).click()
  const box = page.getByRole('textbox', { name: 'Income decrease' })
  await expect(box).toHaveAttribute('aria-invalid', 'true')
  await expect(box, 'the error text is tied to its field').toHaveAccessibleDescription(/\w{3}/)
  await page.getByRole('button', { name: /^Alerts/ }).click()
  await expect(page.getByRole('dialog', { name: 'Current alerts' })).toBeVisible()
  const found = await audit(page, 'error and alerts')
  await page.setViewportSize({ width: 375, height: 800 })
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Open menu' }).click()
  await expect(page.getByRole('dialog', { name: 'Menu' })).toBeVisible()
  found.push(...(await audit(page, 'menu')))
  expect(found).toEqual([])
})

test('the phone menu works with the keyboard alone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await ready(page, '/lender/income/ravi')
  const open = page.getByRole('button', { name: 'Open menu' })
  const menu = page.getByRole('dialog', { name: 'Menu' })
  await open.focus()
  await page.keyboard.press('Enter')
  await expect(menu).toBeVisible()
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press('Tab')
    // Focus stays in the menu, or passes through the browser's own controls; never the page behind it.
    expect(await page.evaluate(() => document.activeElement === document.body || !!document.activeElement?.closest('dialog'))).toBe(true)
  }
  await page.keyboard.press('Escape')
  await expect(menu).toBeHidden()
  await expect(open).toBeFocused()
  await page.keyboard.press('Enter')
  await menu.getByRole('link', { name: 'Stress Testing' }).focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/stress\/ravi/)
  await expect(menu).toBeHidden()
  await expect(page.locator('main')).toBeFocused()
})

test('every page has its own title, and focus follows navigation', async ({ page }) => {
  await ready(page, '/lender')
  await expect(page).toHaveTitle('Overview · FlexiCredit')
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('main')).toBeFocused()
  await page.getByRole('navigation').getByRole('link', { name: 'Applicants' }).click()
  await expect(page).toHaveTitle('Applicants · FlexiCredit')
  await expect(page.locator('main')).toBeFocused()
  await ready(page, '/lender/affordability/ravi')
  const choose = page.getByLabel('Switch applicant')
  await choose.focus()
  await choose.selectOption('meena')
  await expect(page).toHaveURL(/meena/)
  await expect(choose, 'the menu in use keeps focus').toBeFocused()

  await asWorkerApp(page, 'ravi', 'mr')
  await ready(page, '/worker')
  const titles = new Set([await page.title()])
  for (const link of (await page.getByRole('navigation').getByRole('link').all()).slice(1)) {
    await link.click()
    await expect(page.locator('main')).toBeFocused()
    titles.add(await page.title())
  }
  expect(titles.size).toBe(5)
})

test('sliders, choices and the simulator answer to the keyboard, with a visible focus ring', async ({ page }) => {
  await asWorkerApp(page)
  await ready(page, '/worker/simulator')
  const slider = page.getByRole('slider').first()
  await slider.focus()
  await page.keyboard.press('ArrowRight')
  await expect(slider).not.toHaveValue('0')
  await expect(slider).toHaveAttribute('aria-valuetext', /\d+ %/)
  await expect(page.getByTestId('then-income')).toContainText('₹')
  for (const path of ['/worker/simulator', '/worker/planner', '/lender/stress/ravi']) {
    await ready(page, path)
    for (let i = 0; i < 20; i++) {
      await page.keyboard.press('Tab')
      const seen = await page.evaluate(() => {
        const e = document.activeElement as HTMLElement
        if (!e || e === document.body) return 'ok'
        // The ring is on the control itself or, for choices, on the box around it.
        for (let n: HTMLElement | null = e, up = 0; n && up < 3; n = n.parentElement, up++) { const s = getComputedStyle(n); if (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2) return 'ok' }
        return e.outerHTML.slice(0, 160)
      })
      expect(seen, `${path}, stop ${i}`).toBe('ok')
    }
  }
})
