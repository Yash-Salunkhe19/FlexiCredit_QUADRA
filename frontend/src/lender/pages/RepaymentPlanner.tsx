import { Check, Star, X } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { useParams } from 'react-router'
import { useRepaymentPlan } from '@/api/hooks'
import type { Repayment, RepaymentRequest } from '@/api/types'
import { ChartCard, DataTable, MonthlyColumns } from '@/components/charts'
import { AmountField, Choices } from '@/components/fields'
import { Button, Card, cx, ErrorState, LoadingState, Metric, Notice } from '@/components/ui'
import { formatInr, isNegative, toInput, withRupees } from '@/lib/format'
import { useReveal } from '@/lib/reveal'
import { amountError, noErrors, numberError } from '@/lib/validate'
import { ApplicantHeader } from '../ApplicantHeader'

type Constraint = NonNullable<RepaymentRequest['constraint']>
type Request = Partial<RepaymentRequest> & { worker_id: string }
const DURATIONS = [6, 9, 12, 18, 24, 36]
const STARTING = [6, 12, 18, 24]
const LIMITS: Record<Constraint, string> = { conservative: 'Careful estimate', lean: 'Lean month', severe: 'Severe month' }

function Fits({ fits }: { fits: Constraint[] }) {
  return (
    <ul className="space-y-1">
      {(Object.keys(LIMITS) as Constraint[]).map((c) => {
        const ok = fits.includes(c)
        const Icon = ok ? Check : X
        return <li key={c} className={cx('flex items-center gap-1.5 whitespace-nowrap text-xs', ok ? 'font-medium text-teal' : 'text-muted')}><Icon className="size-3.5" aria-label={ok ? 'Fits' : 'Does not fit'} />{LIMITS[c].split(' ')[0]}</li>
      })}
    </ul>
  )
}

function Plan({ data }: { data: Repayment }) {
  const { plan } = data
  const months = (n: number) => `${n} months`
  const cover = [
    { header: 'Total interest', align: 'right' as const, cell: (o: (typeof plan.options)[number]) => formatInr(o.total_interest) },
    { header: 'Total repaid', align: 'right' as const, wide: true, cell: (o: (typeof plan.options)[number]) => formatInr(o.total_repayment) },
  ]
  return (
    <>
      <Card>
        <div className="grid gap-6 sm:grid-cols-3">
          <Metric size="lg" label="Suggested duration" value={plan.recommended_tenure_months ? months(plan.recommended_tenure_months) : 'None fits'} testId="plan-duration" />
          <Metric size="lg" label="Monthly limit used" value={formatInr(plan.emi_limit)} note={LIMITS[plan.constraint]} testId="plan-limit" />
          <Metric size="lg" label="Loan this limit supports" value={formatInr(plan.amount_that_would_fit)} note="At the longest duration compared" testId="plan-amount" />
        </div>
        <div className="mt-5"><Notice tone={plan.status === 'ok' ? 'neutral' : 'caution'}>{withRupees(plan.explanation)}</Notice></div>
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <ChartCard title="Monthly EMI" subtitle="Longer durations lower the monthly amount" rows={plan.options} columns={[{ header: 'Duration', cell: (o) => months(o.tenure_months) }, { header: 'EMI', align: 'right', cell: (o) => formatInr(o.emi) }]}>
          <MonthlyColumns height={220} label="Monthly EMI by duration" seriesName="EMI" data={plan.options.map((o) => ({ month: `${o.tenure_months} mo`, amount: o.emi }))} references={[{ label: 'Limit', value: plan.emi_limit }]} />
        </ChartCard>
        <ChartCard title="Total interest" subtitle="Longer durations cost more overall" rows={plan.options} columns={[{ header: 'Duration', cell: (o) => months(o.tenure_months) }, { header: 'Interest', align: 'right', cell: (o) => formatInr(o.total_interest) }]}>
          <MonthlyColumns height={220} label="Total interest by duration" seriesName="Interest" data={plan.options.map((o) => ({ month: `${o.tenure_months} mo`, amount: o.total_interest }))} />
        </ChartCard>
      </div>
      <Card title="Durations compared" subtitle="Which monthly limits each option stays within">
        <DataTable caption="Durations compared" rows={plan.options} columns={[
          { header: 'Duration', cell: (o) => <><span className="whitespace-nowrap font-medium text-navy">{months(o.tenure_months)}</span>{o.tenure_months === plan.recommended_tenure_months && <span className="mt-0.5 flex items-center gap-1 text-xs font-medium text-teal"><Star className="size-3" aria-hidden />Suggested</span>}</> },
          { header: 'EMI', align: 'right', cell: (o) => <span className="font-semibold text-navy">{formatInr(o.emi)}</span> },
          { header: 'Headroom', align: 'right', wide: true, cell: (o) => <span className={isNegative(o.headroom) ? 'text-risk-ink' : undefined}>{formatInr(o.headroom, { sign: true })}</span> },
          ...cover.map((c) => ({ ...c, wide: true })),
          { header: 'Stays within', cell: (o) => <Fits fits={o.fits} /> },
        ]} />
      </Card>
      {plan.instalments.length > 0 && (
        <Card title="Your monthly amounts" subtitle="How long each amount takes to clear the loan">
          <DataTable caption="Monthly amounts compared" rows={plan.instalments} columns={[
            { header: 'Monthly amount', cell: (o) => <span className="num font-semibold text-navy">{formatInr(o.emi)}</span> },
            { header: 'Time needed', cell: (o) => (o.months_needed == null ? 'Not cleared within 120 months' : months(o.months_needed)) },
            { header: 'Total interest', align: 'right', wide: true, cell: (o) => formatInr(o.total_interest) },
            { header: 'Stays within', cell: (o) => <Fits fits={o.fits} /> },
          ]} />
        </Card>
      )}
      {plan.due_dates.length > 0 && (
        <Card title="Due dates compared" subtitle="Average earnings received in the 7 days up to each date">
          <ul className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
            {plan.due_dates.map((d) => (
              <li key={d.day}>
                <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                  <span className="flex items-center gap-2 font-medium text-navy">Day {d.day}{d.day === plan.recommended_due_day && <span className="flex items-center gap-1 text-xs text-teal"><Star className="size-3" aria-hidden />Suggested</span>}</span>
                  <span className="num text-muted"><span className="font-medium text-ink">{formatInr(d.average_income_before)}</span> · {d.share_of_monthly_income_pct}%</span>
                </div>
                <div className="h-2 rounded-full bg-canvas" aria-hidden><div className={cx('h-full rounded-r-md', d.day === plan.recommended_due_day ? 'bg-series-1' : 'bg-[#8b98a7]')} style={{ width: `${Math.min(100, Number(d.share_of_monthly_income_pct))}%` }} /></div>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-muted">Percentages are shares of average monthly earnings. Past payout timing may change.</p>
        </Card>
      )}
    </>
  )
}

function Planner({ id }: { id: string }) {
  const [request, setRequest] = useState<Request>({ worker_id: id })
  // Loan terms start as the backend's own values; null means "not edited".
  const [principal, setPrincipal] = useState<string | null>(null)
  const [rate, setRate] = useState<string | null>(null)
  const [durations, setDurations] = useState(STARTING)
  const [amounts, setAmounts] = useState('')
  const [constraint, setConstraint] = useState<Constraint>('conservative')
  const [errors, setErrors] = useState<Record<string, string | undefined>>({})
  const query = useRepaymentPlan(request)
  const { ref, reveal } = useReveal()
  const loan = principal ?? toInput(query.data?.principal)
  const annual = rate ?? toInput(query.data?.annual_rate_pct)

  function submit(e: FormEvent) {
    e.preventDefault()
    const list = amounts.split(/[\s,]+/).filter(Boolean)
    const found = {
      loan: principal == null ? undefined : amountError(principal),
      rate: rate == null ? undefined : numberError(rate, 100, { decimals: true }),
      durations: durations.length ? undefined : 'Choose at least one duration.',
      amounts: list.length > 6 ? 'Compare up to 6 amounts at a time.' : list.map((a) => amountError(a)).find(Boolean),
    }
    setErrors(found)
    if (!noErrors(found)) return
    setRequest({ worker_id: id, tenures_months: durations, constraint, ...(principal != null && { principal }), ...(rate != null && { annual_rate_pct: rate }), ...(list.length && { instalments: list }) })
    reveal()
  }
  function reset() {
    setPrincipal(null); setRate(null); setDurations(STARTING); setAmounts(''); setConstraint('conservative'); setErrors({})
    setRequest({ worker_id: id })
  }
  const toggle = (n: number) => setDurations((d) => (d.includes(n) ? d.filter((x) => x !== n) : [...d, n].sort((a, b) => a - b)))

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[360px_minmax(0,1fr)]">
      <Card title="Loan and limits" subtitle="Hypothetical. Nothing is saved or agreed.">
        <form onSubmit={submit} noValidate className="space-y-5">
          <AmountField label="Loan amount (₹)" value={loan} onChange={setPrincipal} error={errors.loan} hint={query.data?.principal_basis === 'derived_from_proposed_emi' && principal == null ? 'Worked out by the engine from the proposed EMI' : undefined} />
          <AmountField label="Interest rate (% a year)" value={annual} onChange={setRate} error={errors.rate} />
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium text-navy">Durations to compare (months)</legend>
            <div className="flex flex-wrap gap-2">
              {DURATIONS.map((n) => (
                <label key={n} className={cx('flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm font-medium', durations.includes(n) ? 'border-teal bg-mint text-teal' : 'border-line text-muted hover:bg-canvas')}>
                  <input type="checkbox" checked={durations.includes(n)} onChange={() => toggle(n)} className="accent-teal" />{n}
                </label>
              ))}
            </div>
            {errors.durations && <p role="alert" className="mt-1 text-sm text-risk-ink">{errors.durations}</p>}
          </fieldset>
          <AmountField list label="Monthly amounts to try (₹)" value={amounts} onChange={setAmounts} error={errors.amounts} hint="Optional. Separate amounts with commas." />
          <Choices legend="Repayments should stay within" name="constraint" value={constraint} onChange={setConstraint} options={[
            { value: 'conservative', label: 'The careful estimate', hint: 'The maximum affordable EMI' },
            { value: 'lean', label: 'A lean month too', hint: 'Also keeps the buffer in a lean month' },
            { value: 'severe', label: 'A severe month too', hint: 'Also keeps the buffer in a severe month' },
          ]} />
          <div className="flex gap-2">
            <Button type="submit" busy={query.isFetching} className="flex-1">Compare options</Button>
            <Button variant="secondary" onClick={reset}>Reset</Button>
          </div>
        </form>
      </Card>
      <div ref={ref} className="min-w-0 scroll-mt-20 space-y-6" aria-busy={query.isFetching}>
        {query.isPending ? <LoadingState /> : query.isError ? <Card><ErrorState error={query.error} onRetry={() => query.refetch()} /></Card>
          : query.data.plan.status === 'insufficient_data' ? <Notice tone="neutral" title="More history is needed">{query.data.plan.explanation}</Notice> : <Plan data={query.data} />}
      </div>
    </div>
  )
}

export function RepaymentPlanner() {
  const id = useParams().id!
  return (
    <>
      <ApplicantHeader id={id} title="Adaptive Repayment Planner" />
      <Planner key={id} id={id} />
    </>
  )
}
