import axios, { type AxiosInstance } from 'axios'
import { access, GATED } from '@/lib/access'

/**
 * Demo access as documented by the backend. These headers only choose which view the
 * backend returns: they are not authentication.
 */
export type DemoSession = { role: 'lender' } | { role: 'worker'; workerId: string }

export class ApiError extends Error {
  readonly code: string
  readonly status: number | null
  readonly details: { field?: string; message?: string }[]

  constructor(message: string, code: string, status: number | null, details: ApiError['details'] = []) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
    this.details = details
  }
}

export const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8000'

// Free hosting needs about a minute to wake up. On a developer's computer a silent backend should be reported sooner.
const TIMEOUT = GATED ? 90_000 : 20_000
/** A receipt of up to 5 MB takes a while on a slow mobile connection. */
const UPLOAD_TIMEOUT = 180_000

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error
  if (axios.isAxiosError(error)) {
    const body = error.response?.data?.error
    if (body) return new ApiError(body.message, body.code, error.response!.status, body.details)
    if (error.response) return new ApiError('The server gave an unexpected reply.', 'bad_reply', error.response.status)
    return new ApiError('The FlexiCredit service cannot be reached. Check that the backend is running.', 'offline', null)
  }
  return new ApiError(error instanceof Error ? error.message : 'Something went wrong.', 'unknown', null)
}

/** An API client for one role. Every call returns the envelope's `data`, or throws an ApiError. */
export function createClient(session: DemoSession, http: AxiosInstance = axios.create()) {
  const headers: Record<string, string> = { 'X-Demo-Role': session.role }
  if (session.role === 'worker') headers['X-Demo-Worker-Id'] = session.workerId

  type Options = { params?: object; data?: object; signal?: AbortSignal; timeout?: number }
  async function request(method: 'get' | 'post' | 'put' | 'delete', path: string, options: Options & { responseType?: 'blob' }) {
    const passcode = access.passcode()
    try {
      return await http.request({
        baseURL: `${API_BASE_URL}/api/v1`, url: path, method, headers: passcode ? { ...headers, Authorization: `Bearer ${passcode}` } : headers, timeout: TIMEOUT, ...options,
      })
    } catch (error) {
      // When a file was asked for, the backend's explanation arrives as a file too.
      if (axios.isAxiosError(error) && error.response?.data instanceof Blob) error.response.data = await error.response.data.text().then(JSON.parse).catch(() => null)
      const problem = toApiError(error)
      if (problem.code === 'access_denied') access.refuse(passcode)
      throw problem
    }
  }
  async function call<T>(method: 'get' | 'post' | 'put' | 'delete', path: string, options: Options) {
    const reply = await request(method, path, options)
    if (reply.data?.success !== true) throw new ApiError('The server gave an unexpected reply.', 'bad_reply', reply.status)
    return reply.data.data as T
  }
  return {
    session,
    get: <T>(path: string, params?: object, signal?: AbortSignal) => call<T>('get', path, { params, signal }),
    post: <T>(path: string, data: object, signal?: AbortSignal) => call<T>('post', path, { data, signal }),
    upload: <T>(method: 'post' | 'put', path: string, data: FormData) => call<T>(method, path, { data, timeout: UPLOAD_TIMEOUT }),
    delete: <T>(path: string, params?: object) => call<T>('delete', path, { params }),
    file: async (path: string, signal?: AbortSignal) => (await request('get', path, { signal, responseType: 'blob', timeout: UPLOAD_TIMEOUT })).data as Blob,
  }
}

export type ApiClient = ReturnType<typeof createClient>

/** Asks for nothing but a sign of life, which also starts a sleeping host. */
export const wake = (http: AxiosInstance = axios.create()) => http.get(`${API_BASE_URL}/api/v1/health`, { timeout: TIMEOUT })

/** Resolves only when the backend accepts the passcode and its database answers. */
export async function checkPasscode(code: string, http: AxiosInstance = axios.create()) {
  // Anything else cannot be sent in a header, so it cannot be right either.
  if (!/^[!-~]+$/.test(code)) throw new ApiError('The passcode is not correct.', 'access_denied', 401)
  try {
    const reply = await http.get(`${API_BASE_URL}/api/v1/health/database`, { headers: { Authorization: `Bearer ${code}` }, timeout: TIMEOUT })
    if (reply.data?.success !== true) throw new ApiError('The server gave an unexpected reply.', 'bad_reply', reply.status)
  } catch (error) {
    throw toApiError(error)
  }
}
