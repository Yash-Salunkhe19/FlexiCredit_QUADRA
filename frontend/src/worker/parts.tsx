import type { UseQueryResult } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { createContext, type ReactNode, useContext } from 'react'
import { Link } from 'react-router'
import { ApiError, toApiError } from '@/api/client'
import type { Worker } from '@/api/types'
import { cx, ErrorState, LoadingState } from '@/components/ui'
import { useI18n } from './i18n'

export const WorkerContext = createContext<Worker | null>(null)

/** The one worker this app is open for. Screens never choose a worker themselves. */
export function useMe(): Worker {
  const worker = useContext(WorkerContext)
  if (!worker) throw new Error('useMe must be used inside the Worker App')
  return worker
}

export function Failed({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { t } = useI18n()
  const e = toApiError(error)
  const text = e.code === 'offline' ? t.common.offline : e.status === 404 ? t.common.notFound : t.common.serverError
  return <ErrorState error={new ApiError(text, e.code, e.status)} onRetry={onRetry} title={t.common.errorTitle} retryLabel={t.common.retry} />
}

/** Loading, error or data, in the chosen language. */
export function Loaded<D>({ query, children }: { query: UseQueryResult<D>; children: (data: D) => ReactNode }) {
  const { t } = useI18n()
  if (query.isPending) return <LoadingState label={t.common.loading} />
  if (query.isError) return <Failed error={query.error} onRetry={() => query.refetch()} />
  return <>{children(query.data)}</>
}

export function Panel({ title, subtitle, action, children, className }: { title?: ReactNode; subtitle?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx('min-w-0 rounded-3xl bg-white p-5 shadow-[0_1px_3px_rgb(16_43_70/0.06)]', className)}>
      {title && (
        <header className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold">{title}</h2>
            {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      {children}
    </section>
  )
}

export function Title({ children, subtitle, back }: { children: ReactNode; subtitle?: ReactNode; back?: string }) {
  const { t } = useI18n()
  return (
    <div className="flex items-start gap-3">
      {back && <Link to={back} aria-label={t.common.back} className="grid size-11 shrink-0 place-items-center rounded-full bg-white text-navy shadow-[0_1px_3px_rgb(16_43_70/0.06)] hover:bg-mint"><ArrowLeft className="size-5" aria-hidden /></Link>}
      <div className={cx('min-w-0', back && 'pt-1')}>
        <h1 className="text-2xl font-semibold tracking-tight">{children}</h1>
        {subtitle && <p className="mt-1 text-muted">{subtitle}</p>}
      </div>
    </div>
  )
}
