import axios, { type AxiosInstance } from 'axios'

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

  async function call<T>(method: 'get' | 'post', path: string, options: { params?: object; data?: object; signal?: AbortSignal }) {
    try {
      const reply = await http.request({
        baseURL: `${API_BASE_URL}/api/v1`, url: path, method, headers, timeout: 20_000, ...options,
      })
      if (reply.data?.success !== true) throw new ApiError('The server gave an unexpected reply.', 'bad_reply', reply.status)
      return reply.data.data as T
    } catch (error) {
      throw toApiError(error)
    }
  }
  return {
    session,
    get: <T>(path: string, params?: object, signal?: AbortSignal) => call<T>('get', path, { params, signal }),
    post: <T>(path: string, data: object, signal?: AbortSignal) => call<T>('post', path, { data, signal }),
  }
}

export type ApiClient = ReturnType<typeof createClient>
