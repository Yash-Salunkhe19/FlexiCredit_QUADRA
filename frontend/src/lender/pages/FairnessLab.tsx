import { useState } from 'react'
import { useFairness, useWorkers } from '@/api/hooks'
import type { Category, Fairness, WorkerListItem } from '@/api/types'
import { ChartCard, DataTable, MonthlyColumns } from '@/components/charts'
import { Button, Card, cx, EmptyState, ErrorState, Loaded, LoadingState, Metric, Notice, PageHeader, StatusBadge } from '@/components/ui'
import { formatInr, humanise } from '@/lib/format'
import { describe, OUTCOMES } from '@/lib/status'
import { CATEGORIES } from '../categories'

const MEASURES: { field: string; label: string; kind: 'outcome' | 'money' | 'signed' | 'score' | 'codes' }[] = [
  { field: 'outcome', label: 'Outcome', kind: 'outcome' },
  { field: 'average_income', label: 'Average income', kind: 'money' },
  { field: 'conservative_income', label: 'Conservative income (P25)', kind: 'money' },
  { field: 'maximum_affordable_emi', label: 'Maximum affordable EMI', kind: 'money' },
  { field: 'repayment_headroom', label: 'Repayment headroom', kind: 'signed' },
  { field: 'normal_cash_above_buffer', label: 'Normal month, against the buffer', kind: 'signed' },
  { field: 'lean_cash_above_buffer', label: 'Lean month, against the buffer', kind: 'signed' },
  { field: 'severe_cash_above_buffer', label: 'Severe month, against the buffer', kind: 'signed' },
  { field: 'resilience_score', label: 'Resilience (out of 100)', kind: 'score' },
  { field: 'risks', label: 'Risks listed', kind: 'codes' },
  { field: 'recommendations', label: 'Recommendations listed', kind: 'codes' },
]
const label = (field: string) => MEASURES.find((m) => m.field === field)?.label ?? humanise(field)

function show(kind: (typeof MEASURES)[number]['kind'], value: string | undefined): string {
  if (value == null || value === 'None') return '—'
  if (kind === 'outcome') return describe(OUTCOMES, value).label
  if (kind === 'codes') return value ? `${value.split(', ').length} items` : 'None'
  return kind === 'score' ? value : formatInr(value, { sign: kind === 'signed' })
}

const Same = ({ same }: { same: boolean }) => <StatusBadge tone={same ? 'good' : 'risk'}>{same ? 'Same result' : 'Differs'}</StatusBadge>

function Results({ data, workers }: { data: Fairness; workers: WorkerListItem[] }) {
  const [chosen, setChosen] = useState<string>()
  const name = (id: string) => workers.find((w) => w.id === id)?.name ?? id
  const profile = data.profiles.find((p) => p.worker_id === chosen) ?? data.profiles[0]
  if (!profile) return null
  const changed = new Set(profile.differences.map((d) => d.field))
  const at = (c: Category, field: string) => profile.outcomes[c]?.[field]
  const maximum = CATEGORIES.map((c) => ({ ...c, amount: at(c.value, 'maximum_affordable_emi') })).filter((c) => c.amount && c.amount !== 'None')
  return (
    <>
      <section aria-label="Check summary" className="card grid gap-6 p-5 sm:grid-cols-3">
        <Metric size="lg" label="Profiles checked" value={data.profiles_checked} testId="fairness-checked" />
        <Metric size="lg" label="Profiles that changed" value={data.profiles_with_differences} tone={data.profiles_with_differences ? 'risk' : 'good'} note="When only the category label changed" testId="fairness-differences" />
        <Metric size="lg" label="Category labels tried" value={CATEGORIES.length} note="On every profile" />
      </section>
      <Notice tone="caution" title="What this check does not show">{data.limitation}</Notice>
      <div className="space-y-6">
        <Card title="Result by category label" subtitle="Same financial records, four different labels">
          <label className="mb-4 flex flex-wrap items-center gap-2 text-sm text-muted">Profile
            <select value={profile.worker_id} onChange={(e) => setChosen(e.target.value)} className="h-10 rounded-xl border border-line bg-white px-3 text-ink">
              {data.profiles.map((p) => <option key={p.worker_id} value={p.worker_id}>{name(p.worker_id)}</option>)}
            </select>
          </label>
          <DataTable caption="Result by category label" rows={MEASURES.filter((m) => CATEGORIES.some((c) => at(c.value, m.field) != null))} columns={[
            { header: 'Measure', cell: (m) => <><span className="flex flex-wrap items-center justify-between gap-2 font-medium text-navy">{m.label}<span className="xl:hidden"><Same same={!changed.has(m.field)} /></span></span><span className="mt-1 block text-muted xl:hidden">{CATEGORIES.map((c) => <span key={c.value} className="flex justify-between gap-3"><span>{c.label}</span><span className="num text-ink">{show(m.kind, at(c.value, m.field))}</span></span>)}</span></> },
            ...CATEGORIES.map((c) => ({ header: c.label, align: 'right' as const, wide: 'xl' as const, cell: (m: (typeof MEASURES)[number]) => show(m.kind, at(c.value, m.field)) })),
            { header: 'Compared', wide: 'xl', cell: (m) => <Same same={!changed.has(m.field)} /> },
          ]} />
          {profile.differences.length > 0 && (
            <div className="mt-4"><Notice tone="risk" title="These results changed with the label">
              <ul className="list-disc pl-4">{profile.differences.map((d) => <li key={d.field}>{label(d.field)}: {CATEGORIES.map((c) => `${c.label} ${show(MEASURES.find((m) => m.field === d.field)?.kind ?? 'score', d.values[c.value])}`).join(', ')}</li>)}</ul>
            </Notice></div>
          )}
        </Card>
        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
          <ChartCard title="Maximum EMI by label" subtitle={name(profile.worker_id)} rows={maximum} columns={[{ header: 'Category label', cell: (c) => c.label }, { header: 'Maximum EMI', align: 'right', cell: (c) => formatInr(c.amount) }]}>
            {maximum.length > 0 && maximum.every((c) => c.amount === '0.00') ? <EmptyState title="₹0 under every label">This profile has no capacity for another EMI, whichever label is used.</EmptyState> : maximum.length ? <MonthlyColumns height={220} label={`Maximum EMI by category label for ${name(profile.worker_id)}`} seriesName="Maximum EMI" data={maximum.map((c) => ({ month: c.label.split(/[ -]/)[0]!, amount: c.amount! }))} /> : <EmptyState title="No estimate for this profile">There is not enough history, whichever label is used.</EmptyState>}
          </ChartCard>
          <Card title="All profiles">
            <ul className="space-y-2.5" aria-label="All profiles">
              {data.profiles.map((p) => <li key={p.worker_id} className="flex items-center justify-between gap-3 text-sm"><span><span className="font-medium text-navy">{name(p.worker_id)}</span> <span className="text-muted">· {workers.find((w) => w.id === p.worker_id)?.category_label}</span></span><Same same={p.consistent} /></li>)}
            </ul>
          </Card>
          <Card title="How the check works" className="md:col-span-2 xl:col-span-1">
            <p className="text-sm leading-relaxed text-muted">The engine assesses each profile four times. Income, expenses, EMIs and savings stay the same; only the worker-category label changes. If the label had an effect of its own, the results would differ.</p>
          </Card>
        </div>
      </div>
    </>
  )
}

function Lab({ workers }: { workers: WorkerListItem[] }) {
  const all = workers.map((w) => w.id).slice(0, 20) // the most the backend accepts in one check
  const [selected, setSelected] = useState(all)
  const [applied, setApplied] = useState(all)
  const query = useFairness(applied)
  const toggle = (id: string) => setSelected((s) => all.filter((x) => (x === id ? !s.includes(x) : s.includes(x))))
  return (
    <>
      <Card title="Profiles to check">
        <fieldset className="flex flex-wrap items-center gap-2">
          <legend className="sr-only">Profiles to check</legend>
          {workers.filter((w) => all.includes(w.id)).map((w) => (
            <label key={w.id} className={cx('flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm font-medium', selected.includes(w.id) ? 'border-teal bg-mint text-teal' : 'border-line text-muted hover:bg-canvas')}>
              <input type="checkbox" checked={selected.includes(w.id)} onChange={() => toggle(w.id)} className="accent-teal" />{w.name}
            </label>
          ))}
          <Button className="sm:ml-auto" busy={query.isFetching} disabled={!selected.length} onClick={() => (selected.join() === applied.join() ? query.refetch() : setApplied(selected))}>Run check</Button>
        </fieldset>
        {!selected.length && <p className="mt-2 text-sm text-amber-ink">Choose at least one profile.</p>}
      </Card>
      {query.isPending ? <LoadingState label="Checking" /> : query.isError ? <Card><ErrorState error={query.error} onRetry={() => query.refetch()} /></Card> : <Results data={query.data} workers={workers} />}
    </>
  )
}

export function FairnessLab() {
  const workers = useWorkers()
  return (
    <>
      <PageHeader title="Fairness Lab" subtitle="Does the worker-category label change an assessment on its own?" />
      <Loaded query={workers}>{({ items }) => (items.length ? <Lab workers={items} /> : <EmptyState title="No profiles to check" />)}</Loaded>
    </>
  )
}
