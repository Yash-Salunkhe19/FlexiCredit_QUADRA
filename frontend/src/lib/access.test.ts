import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { expect, it } from 'vitest'
import { checkPasscode, createClient } from '@/api/client'
import { access } from './access'

const denied = { success: false, data: null, error: { code: 'access_denied', message: 'No.', details: [] } }
/** Replaces only the network transport. `during` runs while the request is on its way. */
function http(ok: boolean, seen: InternalAxiosRequestConfig[] = [], during = () => {}) {
  return axios.create({
    adapter: async (config) => {
      seen.push(config)
      during()
      const response = { status: ok ? 200 : 401, data: ok ? { success: true, data: 1 } : denied, statusText: '', headers: {}, config }
      if (!ok) throw new AxiosError('failed', 'ERR', config, null, response)
      return response
    },
  })
}

it('sends the passcode only when there is one', async () => {
  const seen: InternalAxiosRequestConfig[] = []
  const client = createClient({ role: 'lender' }, http(true, seen))
  await client.get('/x')
  access.accept('demo-code-1')
  await client.get('/x')
  expect(seen.map((c) => c.headers.get('Authorization') ?? null)).toEqual([null, 'Bearer demo-code-1'])
  expect(seen.some((c) => `${c.baseURL}${c.url}${JSON.stringify(c.params ?? '')}`.includes('demo-code-1'))).toBe(false)
})
it('forgets a refused passcode, but not one entered in the meantime', async () => {
  access.accept('old')
  await expect(createClient({ role: 'lender' }, http(false, [], () => access.accept('new'))).get('/x')).rejects.toMatchObject({ status: 401 })
  expect(access.passcode()).toBe('new')
  await expect(createClient({ role: 'lender' }, http(false)).get('/x')).rejects.toMatchObject({ code: 'access_denied' })
  expect(access.passcode()).toBeNull()
})
it('leaving forgets the passcode and the chosen profile', () => {
  access.accept('code')
  sessionStorage.setItem('flexicredit.workerId', 'ravi')
  sessionStorage.setItem('other', 'kept')
  access.leave()
  expect({ ...sessionStorage }).toEqual({ other: 'kept' })
})
it('never sends something that cannot be a passcode', async () => {
  const seen: InternalAxiosRequestConfig[] = []
  for (const code of ['', 'two words', 'पासकोड', 'a\nb']) await expect(checkPasscode(code, http(true, seen))).rejects.toMatchObject({ code: 'access_denied' })
  expect(seen).toEqual([])
  await expect(checkPasscode('right', http(true, seen))).resolves.toBeUndefined()
})
