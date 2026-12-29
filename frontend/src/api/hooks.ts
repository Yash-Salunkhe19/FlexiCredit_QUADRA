import { keepPreviousData, useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, useContext } from 'react'
import type { ApiClient } from './client'
import type * as T from './types'

export const ApiContext = createContext<ApiClient | null>(null)

export function useApi(): ApiClient {
  const api = useContext(ApiContext)
  if (!api) throw new Error('useApi must be used inside an application layout')
  return api
}

/**
 * Cache keys start with the role, so one interface can never show data fetched for the other.
 * Reads are cancelled when nothing on screen needs them any more, such as after switching applicant.
 */
function useGet<D>(path: string, params?: object, enabled = true) {
  const api = useApi()
  const who = api.session.role === 'worker' ? api.session.workerId : 'lender'
  return useQuery({ queryKey: [who, path, params ?? null], queryFn: ({ signal }) => api.get<D>(path, params, signal), enabled })
}

export const useWorkers = () => useGet<T.WorkerList>('/workers', { limit: 100 })
export const useWorker = (id: string) => useGet<T.Worker>(`/workers/${id}`)
export const useProfile = (id: string) => useGet<T.FinancialProfile>(`/workers/${id}/financial-profile`)
export const useIncome = (id: string) => useGet<T.Income>(`/income/${id}/analytics`)
export const useCleaning = (id: string) => useGet<T.CleaningSummary>('/transactions/cleaning-summary', { worker_id: id })
export const useCashFlow = (id: string) => useGet<T.CashFlow>('/transactions/monthly-cash-flow', { worker_id: id })
export const useAffordability = (id: string) => useGet<T.Affordability>(`/affordability/${id}`)
export const useResilience = (id: string) => useGet<T.Resilience>(`/affordability/${id}/resilience`)
export const useStress = (id: string) => useGet<T.Stress>(`/stress-tests/${id}/comparison`)
export const useBaseline = (id: string) => useGet<T.Baseline>(`/stress-tests/${id}/baseline-comparison`)
export const useAssessments = (id: string) => useGet<T.AssessmentHistory>('/assessments', { worker_id: id, limit: 20 })
export const useAssessment = (assessmentId: string | undefined) =>
  useGet<T.Assessment>(`/assessments/${assessmentId}`, undefined, !!assessmentId)
export const useExplanation = (assessmentId: string | undefined, language: T.Language = 'en') =>
  useGet<T.Explanation>(`/assessments/${assessmentId}/explanation`, { language }, !!assessmentId)
export const useAlerts = (id: string | undefined, language: T.Language = 'en', includePast = false) =>
  useGet<T.Alerts>(`/alerts/${id}`, { language, include_past: includePast }, !!id)

/** From the latest saved assessment. The backend answers 404 when there is none yet. */
export const useRecommendations = (id: string, language: T.Language) => useGet<T.Recommendations>(`/recommendations/${id}`, { language })

export function useTransactions(id: string, classification: string, offset: number, limit = 10) {
  const api = useApi()
  const params = { worker_id: id, classification: classification || undefined, offset, limit }
  return useQuery({
    queryKey: [api.session.role, 'transactions', params],
    queryFn: ({ signal }) => api.get<T.CleanedTransactionList>('/transactions', params, signal),
    placeholderData: keepPreviousData,
  })
}

/** Latest assessment of each applicant. The backend lists assessments per worker, so this is one call each. */
export function useLatestAssessments(ids: string[]) {
  const api = useApi()
  return useQueries({
    queries: ids.map((id) => ({
      queryKey: ['lender', '/assessments', { worker_id: id, limit: 1 }],
      queryFn: ({ signal }) => api.get<T.AssessmentHistory>('/assessments', { worker_id: id, limit: 1 }, signal),
    })),
    combine: (results) => ({
      isPending: results.some((r) => r.isPending),
      error: results.find((r) => r.error)?.error ?? null,
      latest: new Map(results.flatMap((r) => (r.data?.items[0] ? [[r.data.worker_id, r.data.items[0]] as const] : []))),
    }),
  })
}

/** Months of recorded history for each applicant. */
export function useHistoryLengths(ids: string[]) {
  const api = useApi()
  return useQueries({
    queries: ids.map((id) => ({
      queryKey: ['lender', `/income/${id}/average`],
      queryFn: async ({ signal }) => ({ id, months: (await api.get<{ months_observed: number }>(`/income/${id}/average`, undefined, signal)).months_observed }),
    })),
    combine: (results) => new Map(results.flatMap((r) => (r.data ? [[r.data.id, r.data.months] as const] : []))),
  })
}

export function useCreateAssessment() {
  const api = useApi()
  const cache = useQueryClient()
  return useMutation({
    mutationFn: (workerId: string) => api.post<T.Assessment>('/assessments', { worker_id: workerId }),
    onSuccess: () => cache.invalidateQueries(),
  })
}

function usePost<Body extends object, D>(path: string) {
  const api = useApi()
  return useMutation({ mutationFn: (body: Body) => api.post<D>(path, body) })
}

export const useCompareEmis = () => usePost<{ worker_id: string; proposed_emis: string[] }, T.EmiComparison>('/affordability/compare')

/**
 * Hypothetical calculations. The backend stores nothing for these POSTs, so they are read like any other query:
 * the last result stays on screen while the next one is calculated.
 */
function useCalculation<Body extends object, D>(path: string, body: Body | null) {
  const api = useApi()
  const who = api.session.role === 'worker' ? api.session.workerId : 'lender'
  return useQuery({ queryKey: [who, path, body], queryFn: ({ signal }) => api.post<D>(path, body!, signal), enabled: !!body, placeholderData: keepPreviousData })
}

type For<R> = Partial<R> & { worker_id: string }
export const useStressRun = (body: For<T.StressRequest> | null) => useCalculation<For<T.StressRequest>, T.Stress>('/stress-tests/run', body)
export const useSimulation = (body: For<T.TwinRequest>) => useCalculation<For<T.TwinRequest>, T.Twin>('/digital-twin/simulate', body)
export const useRepaymentPlan = (body: For<T.RepaymentRequest>) => useCalculation<For<T.RepaymentRequest>, T.Repayment>('/repayment/options', body)
export const useFairness = (workerIds: string[]) => useCalculation<{ worker_ids: string[] }, T.Fairness>('/fairness/check', workerIds.length ? { worker_ids: workerIds } : null)

// --- Repayments reported by workers. Kept apart from bank records, and no calculation reads them. ---

export const useRepayments = (params: { worker_id?: string; status?: T.ReportedStatus; limit?: number; offset?: number }) => useGet<T.ReportedList>('/repayments', params)
export const useRepayment = (id: string) => useGet<T.ReportedDetail>(`/repayments/${id}`)

/** The receipt image. It needs the same headers as every other request, so it cannot simply be an image address. */
export function useReceipt(id: string, version: number) {
  const api = useApi()
  const who = api.session.role === 'worker' ? api.session.workerId : 'lender'
  return useQuery({ queryKey: [who, `/repayments/${id}/evidence`, version], queryFn: ({ signal }) => api.file(`/repayments/${id}/evidence`, signal), staleTime: Infinity, gcTime: 0 })
}

/** A change to a repayment refreshes repayments only: nothing else depends on them. */
function useRepaymentChange<V, D>(change: (api: ApiClient, v: V) => Promise<D>, evenAfterFailure = true) {
  const api = useApi()
  const cache = useQueryClient()
  return useMutation({
    mutationFn: (v: V) => change(api, v),
    onSettled: (_, error) => (error && !evenAfterFailure ? undefined : cache.invalidateQueries({ predicate: ({ queryKey }) => String(queryKey[1]).startsWith('/repayments') && !String(queryKey[1]).endsWith('/evidence') })),
  })
}

export const useSaveRepayment = () =>
  useRepaymentChange((api, { id, details, receipt }: { id?: string; details: T.ReportedDetails & { version?: number; remove_evidence?: boolean }; receipt: File | null }) => {
    const form = new FormData()
    form.append('details', JSON.stringify(details))
    if (receipt) form.append('receipt', receipt)
    return api.upload<T.ReportedDetail>(id ? 'put' : 'post', id ? `/repayments/${id}` : '/repayments', form)
  })
export const useDeleteRepayment = () => useRepaymentChange((api, { id, version }: { id: string; version: number }) => api.delete(`/repayments/${id}`, { version }))
export const useReview = (id: string) =>
  useRepaymentChange((api, r: { action: 'verify'; body: T.VerifyRequest } | { action: 'reject'; body: T.RejectRequest }) => api.post<T.ReportedDetail>(`/repayments/${id}/${r.action}`, r.body),
    false) // details that changed meanwhile must not be swapped in unnoticed while someone is deciding
