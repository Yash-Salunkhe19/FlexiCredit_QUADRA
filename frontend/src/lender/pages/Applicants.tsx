import { ArrowDown, ArrowUp, ArrowUpDown, Search } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useHistoryLengths, useLatestAssessments, useWorkers } from '@/api/hooks'
import type { WorkerListItem } from '@/api/types'
import { Button, cx, EmptyState, Loaded, PageHeader, StatusBadge } from '@/components/ui'
import { formatInr, plot } from '@/lib/format'
import { describe, OUTCOMES } from '@/lib/status'
import { CATEGORIES } from '../categories'

type SortKey = 'name' | 'category' | 'history' | 'maximum' | 'status'
const HEADERS: { key: SortKey; label: string; right?: boolean; wide?: boolean }[] = [
  { key: 'name', label: 'Applicant' }, { key: 'category', label: 'Category', wide: true }, { key: 'history', label: 'History', right: true, wide: true },
  { key: 'maximum', label: 'Maximum EMI', right: true }, { key: 'status', label: 'Assessment', wide: true },
]
const select = 'h-11 rounded-xl border border-line bg-white px-3 text-sm'

function ApplicantTable({ workers }: { workers: WorkerListItem[] }) {
  const [params, setParams] = useSearchParams()
  const [sort, setSort] = useState<{ key: SortKey; down: boolean }>({ key: 'name', down: false })
  const ids = workers.map((w) => w.id)
  const { latest } = useLatestAssessments(ids)
  const months = useHistoryLengths(ids)
  const q = params.get('q') ?? ''
  const category = params.get('category') ?? ''
  const status = params.get('status') ?? ''
  const update = (key: string, value: string) => setParams((p) => { value ? p.set(key, value) : p.delete(key); return p }, { replace: true })

  const value = (w: WorkerListItem): string | number => ({
    name: w.name, category: w.category_label, history: months.get(w.id) ?? -1,
    maximum: latest.get(w.id)?.maximum_affordable_emi == null ? -1 : plot(latest.get(w.id)!.maximum_affordable_emi),
    status: describe(OUTCOMES, w.assessment_status).label,
  })[sort.key]
  const rows = workers
    .filter((w) => (!q || `${w.name} ${w.id}`.toLowerCase().includes(q.toLowerCase())) && (!category || w.category === category) && (!status || w.assessment_status === status))
    .sort((a, b) => { const x = value(a), y = value(b); return (x < y ? -1 : x > y ? 1 : 0) * (sort.down ? -1 : 1) })

  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap gap-3 border-b border-line p-4">
        <div className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute left-3 top-3.5 size-4 text-slate" aria-hidden />
          <input type="search" aria-label="Filter by name or ID" placeholder="Name or demo ID" value={q} onChange={(e) => update('q', e.target.value)} className="h-11 w-full rounded-xl border border-line pl-9 pr-3 text-sm placeholder:text-muted" />
        </div>
        <select aria-label="Category" value={category} onChange={(e) => update('category', e.target.value)} className={select}>
          <option value="">All categories</option>{CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
        <select aria-label="Assessment status" value={status} onChange={(e) => update('status', e.target.value)} className={select}>
          <option value="">All statuses</option>{Object.entries(OUTCOMES).map(([k, o]) => <option key={k} value={k}>{o.label}</option>)}
        </select>
      </div>
      {rows.length === 0 ? (
        <EmptyState title="No applicants match" action={<Button variant="secondary" onClick={() => setParams({}, { replace: true })}>Clear filters</Button>}>Try another name, category or status.</EmptyState>
      ) : (
        <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label="Applicants">
          <table className="w-full sm:min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-line text-left">
                {HEADERS.map((h) => {
                  const active = sort.key === h.key
                  const Icon = active ? (sort.down ? ArrowDown : ArrowUp) : ArrowUpDown
                  return (
                    <th key={h.key} scope="col" aria-sort={active ? (sort.down ? 'descending' : 'ascending') : 'none'} className={cx('px-4 py-1', h.right && 'text-right', h.wide && 'hidden sm:table-cell')}>
                      <button type="button" onClick={() => setSort({ key: h.key, down: active && !sort.down })} className="inline-flex min-h-10 items-center gap-1.5 font-medium text-muted hover:text-navy">{h.label}<Icon className="size-3.5" aria-hidden /></button>
                    </th>
                  )
                })}
                <th scope="col" className="hidden px-4 sm:table-cell"><span className="sr-only">Action</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((w) => {
                const o = describe(OUTCOMES, w.assessment_status)
                return (
                  <tr key={w.id} className="border-b border-line/60 last:border-0 hover:bg-canvas/60">
                    <td className="px-4 py-3"><Link to={`/lender/applicants/${w.id}`} className="font-medium text-navy hover:underline">{w.name}</Link><span className="block text-xs text-muted">{w.id}{w.city && ` · ${w.city}`}</span><span className="block text-xs text-muted sm:hidden">{w.category_label}{months.has(w.id) && ` · ${months.get(w.id)} months`}</span><span className="mt-1.5 block sm:hidden"><StatusBadge tone={o.tone}>{o.label}</StatusBadge></span></td>
                    <td className="hidden px-4 py-3 sm:table-cell">{w.category_label}</td>
                    <td className="num hidden whitespace-nowrap px-4 py-3 text-right sm:table-cell">{months.has(w.id) ? `${months.get(w.id)} months` : '…'}</td>
                    <td className="num px-4 py-3 text-right font-medium">{formatInr(latest.get(w.id)?.maximum_affordable_emi)}</td>
                    <td className="hidden px-4 py-3 sm:table-cell"><StatusBadge tone={o.tone}>{o.label}</StatusBadge></td>
                    <td className="hidden px-4 py-3 text-right sm:table-cell"><Link to={`/lender/applicants/${w.id}`} aria-label={`View profile of ${w.name}`} className="whitespace-nowrap font-medium text-teal hover:underline">View profile</Link></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="border-t border-line px-4 py-3 text-sm text-muted" role="status">{rows.length} of {workers.length} applicants</p>
    </section>
  )
}

export function Applicants() {
  const workers = useWorkers()
  return (
    <>
      <PageHeader title="Applicants" subtitle="Search synthetic applicants and open a profile. Maximum EMI comes from each applicant's latest assessment." />
      <Loaded query={workers}>{({ items }) => <ApplicantTable workers={items} />}</Loaded>
    </>
  )
}
