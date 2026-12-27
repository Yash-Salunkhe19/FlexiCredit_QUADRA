import type { ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useAssessments, useWorker, useWorkers } from '@/api/hooks'
import { StatusBadge } from '@/components/ui'
import { formatDate } from '@/lib/format'
import { describe, OUTCOMES } from '@/lib/status'

/** Who is being assessed. The menu switches applicant and stays on the same section. */
export function ApplicantHeader({ id, title, action }: { id: string; title?: string; action?: ReactNode }) {
  const worker = useWorker(id)
  const workers = useWorkers()
  const assessments = useAssessments(id)
  const navigate = useNavigate()
  const section = useLocation().pathname.split('/')[2]
  const latest = assessments.data?.items[0]
  const o = describe(OUTCOMES, latest?.outcome ?? 'not_assessed')
  const w = worker.data
  return (
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex min-w-0 items-center gap-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-navy text-lg font-semibold text-white" aria-hidden>{w?.name[0] ?? ''}</span>
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">{title ?? w?.name ?? 'Applicant'}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
            {w && <span>{title ? `${w.name} · ` : ''}{w.category_label}{w.city && ` · ${w.city}`}</span>}
            {assessments.data && <StatusBadge tone={o.tone}>{o.label}</StatusBadge>}
            {latest && <span>Assessed {formatDate(latest.created_at)}</span>}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <select aria-label="Switch applicant" value={id} onChange={(e) => navigate(`/lender/${section}/${e.target.value}`)} className="h-10 rounded-xl border border-line bg-white px-3 text-sm">
          {(workers.data?.items ?? (w ? [w] : [])).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
        {action}
      </div>
    </header>
  )
}
