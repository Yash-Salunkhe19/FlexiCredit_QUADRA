import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { expect, it } from 'vitest'
import { ApiError, createClient } from './client'

type Reply = { status: number; data: unknown }
/** Replaces only the network transport; the client itself is the real one. */
function http(reply: Reply | 'offline', seen: InternalAxiosRequestConfig[] = []) {
  return axios.create({
    adapter: async (config) => {
      seen.push(config)
      if (reply === 'offline') throw new AxiosError('Network Error', 'ERR_NETWORK', config)
      const response = { ...reply, statusText: '', headers: {}, config }
      if (reply.status >= 400) throw new AxiosError('failed', 'ERR', config, null, response)
      return response
    },
  })
}

it('unwraps data and sends the demo headers', async () => {
  const seen: InternalAxiosRequestConfig[] = []
  const client = createClient({ role: 'worker', workerId: 'ravi' }, http({ status: 200, data: { success: true, data: { a: '1.00' } } }, seen))
  expect(await client.get('/x', { q: 1 })).toEqual({ a: '1.00' })
  expect(seen[0]!.headers.get('X-Demo-Role')).toBe('worker')
  expect(seen[0]!.headers.get('X-Demo-Worker-Id')).toBe('ravi')
})
it('keeps the backend error message', async () => {
  const body = { success: false, data: null, error: { code: 'not_found', message: 'Missing.', details: [] } }
  const call = createClient({ role: 'lender' }, http({ status: 404, data: body })).get('/x')
  await expect(call).rejects.toMatchObject({ code: 'not_found', status: 404, message: 'Missing.' })
  await expect(call).rejects.toBeInstanceOf(ApiError)
})
it('reports an unreachable service and malformed replies instead of inventing data', async () => {
  await expect(createClient({ role: 'lender' }, http('offline')).get('/x')).rejects.toMatchObject({ code: 'offline' })
  await expect(createClient({ role: 'lender' }, http({ status: 200, data: '<html>' })).get('/x')).rejects.toMatchObject({ code: 'bad_reply' })
})
it('sends a form with its receipt, and returns a stored receipt as a file', async () => {
  const seen: InternalAxiosRequestConfig[] = []
  const form = new FormData()
  form.append('receipt', new File(['x'], 'r.png'))
  expect(await createClient({ role: 'worker', workerId: 'ravi' }, http({ status: 201, data: { success: true, data: 1 } }, seen)).upload('post', '/repayments', form)).toBe(1)
  expect(seen[0]!.data).toBe(form)
  const picture = new Blob(['x'])
  expect(await createClient({ role: 'lender' }, http({ status: 200, data: picture })).file('/repayments/1/evidence')).toBe(picture)
})
it('explains why a file could not be fetched', async () => {
  const body = { success: false, data: null, error: { code: 'not_found', message: 'No image.', details: [] } }
  const text = async () => JSON.stringify(body)
  const reply = Object.assign(new Blob(['x']), { text })
  await expect(createClient({ role: 'lender' }, http({ status: 404, data: reply })).file('/x')).rejects.toMatchObject({ code: 'not_found', message: 'No image.' })
})
