import { useMemo } from 'react'
import { Link, Navigate, Route, Routes } from 'react-router'
import { createClient, toApiError } from '@/api/client'
import { ApiContext, useWorker } from '@/api/hooks'
import { EmptyState, LoadingState } from '@/components/ui'
import { session } from '@/lib/session'
import { LanguageProvider, useI18n } from './i18n'
import { Failed, WorkerContext } from './parts'
import { Home } from './pages/Home'
import { Insights } from './pages/Insights'
import { MyIncome } from './pages/MyIncome'
import { Planner } from './pages/Planner'
import { Readiness } from './pages/Readiness'
import { Simulator } from './pages/Simulator'
import { WorkerLayout } from './WorkerLayout'

function NotFound() {
  const { t } = useI18n()
  return <EmptyState title={t.common.pageNotFound} action={<Link to="/worker" className="font-medium text-teal underline">{t.common.goHome}</Link>} />
}

function Screens({ id }: { id: string }) {
  const { t } = useI18n()
  const worker = useWorker(id)
  if (worker.isPending) return <LoadingState label={t.common.loading} />
  // The remembered profile no longer exists: choose again.
  if (worker.isError && toApiError(worker.error).status === 404) return <Navigate to="/" replace />
  if (worker.isError) return <Failed error={worker.error} onRetry={() => worker.refetch()} />
  return (
    <WorkerContext value={worker.data}>
      <Routes>
        <Route element={<WorkerLayout />}>
          <Route index element={<Home />} />
          <Route path="readiness" element={<Readiness />} />
          <Route path="planner" element={<Planner />} />
          <Route path="simulator" element={<Simulator />} />
          <Route path="insights" element={<Insights />} />
          <Route path="income" element={<MyIncome />} />
          {(['profile'] as const).map((p) => <Route key={p} path={p} element={<h1 className="text-2xl font-semibold">{t.nav[p]}</h1>} />)}
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </WorkerContext>
  )
}

/** Opens only for the profile chosen on the entry screen. The id is never read from the address. */
export default function WorkerApp() {
  const id = session.workerId()
  const client = useMemo(() => (id ? createClient({ role: 'worker', workerId: id }) : null), [id])
  if (!id || !client) return <Navigate to="/" replace />
  return (
    <ApiContext value={client}>
      <LanguageProvider><Screens id={id} /></LanguageProvider>
    </ApiContext>
  )
}
