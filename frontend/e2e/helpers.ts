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

export const iso = (daysAgo: number) => new Date(Date.now() - daysAgo * 86_400_000).toISOString().slice(0, 10)
export const reference = () => String(Math.floor(1e11 + Math.random() * 8e11))

/** Stores a reported repayment without using the screens. */
export async function storeRepayment(worker: string, more: object = {}, receipt?: Buffer) {
  const form = new FormData()
  form.append('details', JSON.stringify({ amount: '1500', payment_date: iso(4), method: 'upi', details_confirmed: true, ...more }))
  if (receipt) form.append('receipt', new Blob([new Uint8Array(receipt)]), 'receipt.png')
  const json = await (await fetch(`${API}/api/v1/repayments`, { method: 'POST', headers: asWorker(worker), body: form })).json()
  if (!json.success) throw new Error(JSON.stringify(json.error))
  return json.data
}
