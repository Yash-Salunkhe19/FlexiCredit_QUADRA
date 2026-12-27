import { expect, type Page } from '@playwright/test'
const API = process.env.VITE_API_BASE_URL!

export const LENDER = { 'X-Demo-Role': 'lender' }
export const asWorker = (id: string) => ({ 'X-Demo-Role': 'worker', 'X-Demo-Worker-Id': id })

/** Reads the real backend, so screens are compared with what the engine actually returned. */
export async function api<T = any>(path: string, body?: object, headers: Record<string, string> = LENDER): Promise<T> {
  const reply = await fetch(`${API}/api/v1${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  })
  const json = await reply.json()
  if (!json.success) throw new Error(`${path}: ${JSON.stringify(json.error)}`)
  return json.data
}

/** Fails on uncaught errors and on sideways scrolling of the page. */
export function watch(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  return {
    async clean() {
      expect(errors).toEqual([])
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(overflow, 'page scrolls sideways').toBeLessThanOrEqual(0)
    },
  }
}

export async function openWorker(page: Page, id = 'ravi') {
  await page.goto('/')
  await page.getByLabel('Demo profile').fill(id)
  await page.getByRole('button', { name: 'Open app' }).click()
  await page.waitForURL('**/worker')
}

/** Opens the Worker App straight away for one profile, as if it had been chosen on the entry screen. */
export async function asWorkerApp(page: Page, id = 'ravi', language = 'en') {
  await page.addInitScript(([w, l]) => {
    if (sessionStorage.getItem('flexicredit.workerId')) return
    sessionStorage.setItem('flexicredit.workerId', w!)
    sessionStorage.setItem('flexicredit.language', l!)
  }, [id, language])
}
