import { ArrowRight } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { useLatestAssessments, useWorkers } from '@/api/hooks'
import type { WorkerListItem } from '@/api/types'
import { DataTable, Donut, SERIES } from '@/components/charts'
import { Button, Card, EmptyState, ErrorState, Loaded, LoadingState, Metric, PageHeader, StatusBadge } from '@/components/ui'
import { formatDate, formatInr } from '@/lib/format'
import { describe, OUTCOMES } from '@/lib/status'
import { CATEGORIES } from '../categories'

const count = (workers: WorkerListItem[], status: string) => workers.filter((w) => w.assessment_status === status).length

function Outcome({ code }: { code: string }) {
  const o = describe(OUTCOMES, code)
  return <StatusBadge tone={o.tone}>{o.label}</StatusBadge>
}

function Recent({ workers }: { workers: WorkerListItem[] }) {
  const { isPending, error, latest } = useLatestAssessments(workers.map((w) => w.id))
  if (isPending) return <LoadingState />
  if (error) return <ErrorState error={error} />
  const rows = workers.flatMap((w) => { const a = latest.get(w.id); return a ? [{ w, a }] : [] }).sort((x, y) => y.a.created_at.localeCompare(x.a.created_at))
  if (!rows.length) return <EmptyState title="No assessments yet">Open an applicant and run an assessment.</EmptyState>
  return (
    <DataTable caption="Latest assessment of each applicant" rows={rows} columns={[
      { header: 'Applicant', cell: ({ w, a }) => <><Link className="font-medium text-navy hover:underline" to={`/lender/applicants/${w.id}`}>{w.name}</Link><span className="mt-1 block sm:hidden"><Outcome code={a.outcome} /></span></> },
      { header: 'Category', wide: true, cell: ({ w }) => w.category_label },
      { header: 'Assessed', wide: true, cell: ({ a }) => <span className="whitespace-nowrap">{formatDate(a.created_at)}</span> },
      { header: 'Maximum EMI', align: 'right', cell: ({ a }) => formatInr(a.maximum_affordable_emi) },
      { header: 'Proposed EMI', wide: true, align: 'right', cell: ({ a }) => formatInr(a.proposed_emi) },
      { header: 'Outcome', wide: true, cell: ({ a }) => <Outcome code={a.outcome} /> },
    ]} />
  )
}

export function Overview() {
  const workers = useWorkers()
  const navigate = useNavigate()
  return (
    <>
      <PageHeader title="Overview" subtitle="Synthetic applicants and their latest affordability assessments."
        action={<Button onClick={() => navigate('/lender/applicants')}>View applicants <ArrowRight className="size-4" aria-hidden /></Button>} />
      <Loaded query={workers}>
        {({ items, total }) => (
          <>
            <section aria-label="Key figures" className="card grid grid-cols-2 gap-x-4 gap-y-6 p-5 md:gap-x-0 md:grid-cols-4 md:divide-x md:divide-line [&>*]:md:px-5 [&>*:first-child]:md:pl-0">
              <Metric size="lg" label="Synthetic applicants" value={total} testId="total-applicants" />
              <Metric size="lg" label="Assessed" value={items.length - count(items, 'not_assessed')} note={`${count(items, 'not_assessed')} not assessed yet`} />
              <Metric size="lg" label="Conditional or outside capacity" value={count(items, 'conditional') + count(items, 'outside_capacity')} note="Fails at least one test" />
              <Metric size="lg" label="More data needed" value={count(items, 'insufficient_data')} note="Not a negative result" />
            </section>
            <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
              <Card title="Latest assessments" subtitle="Most recent first" className="xl:row-span-2"><Recent workers={items} /></Card>
              <Card title="Worker categories">
                <Donut label="Applicants by worker category" size={140}
                  centre={<><span className="num text-2xl font-semibold text-navy">{total}</span><span className="text-xs text-muted">applicants</span></>}
                  slices={CATEGORIES.map((c, i) => { const n = items.filter((w) => w.category === c.value).length; return { name: c.label, value: n, display: String(n), colour: SERIES[i] } }).filter((s) => s.value)} />
              </Card>
              <Card title="Assessment outcomes" subtitle="Decision support, not approvals">
                <ul className="space-y-2.5">
                  {Object.entries(OUTCOMES).map(([code, o]) => ({ code, o, n: count(items, code) })).filter((x) => x.n).map(({ code, o, n }) => (
                    <li key={code} className="flex items-center justify-between text-sm"><StatusBadge tone={o.tone}>{o.label}</StatusBadge><span className="num font-semibold text-navy">{n}</span></li>
                  ))}
                </ul>
              </Card>
            </div>
          </>
        )}
      </Loaded>
    </>
  )
}
