import { ArrowRight } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { useParams } from 'react-router'
import { useIncome, useSimulation } from '@/api/hooks'
import type { Income, Twin, TwinRequest, TwinState } from '@/api/types'
import { ChartCard, PairedBars } from '@/components/charts'
import { AmountField, Choices, SliderField } from '@/components/fields'
import { Button, Card, cx, ErrorState, Loaded, LoadingState, Notice, StatusBadge } from '@/components/ui'
import { change, formatInr, humanise, isNegative, type Money, withRupees } from '@/lib/format'
import { useReveal } from '@/lib/reveal'
import { AFFORDABILITY, describe, SCENARIO } from '@/lib/status'
import { amountError, noErrors, numberError } from '@/lib/validate'
import { ApplicantHeader } from '../ApplicantHeader'

const WORKING_DAYS = 26 // sent with every request, so the slider and the engine use the same month length
type Duration = NonNullable<TwinRequest['duration']>
type Inputs = { decrease: string; days: string; expense: string; monthly: string; duration: Duration; payouts: Record<string, string> }
const START: Inputs = { decrease: '0', days: '0', expense: '0', monthly: '0', duration: 'one_month', payouts: {} }

const toRequest = (id: string, v: Inputs) => ({
  worker_id: id,
  income_decrease_pct: v.decrease,
  days_without_work: Number(v.days),
  working_days_per_month: WORKING_DAYS,
  unexpected_expense: v.expense,
  monthly_expense_increase: v.monthly,
  payout_reductions_pct: Object.fromEntries(Object.entries(v.payouts).filter(([, pct]) => Number(pct) > 0)),
  duration: v.duration,
})

function Figure({ label, from, to, testId, signed }: { label: string; from: Money; to: Money; testId: string; signed?: boolean }) {
  const delta = change(from, to)
  const same = delta === '0.00' || delta == null
  return (
    <div className="card min-w-0 p-4">
      <p className="text-sm text-muted">{label}</p>
      <p data-testid={testId} className={cx('num mt-1 text-2xl font-semibold tracking-tight', isNegative(to) ? 'text-risk-ink' : 'text-navy')}>{formatInr(to, { sign: signed })}</p>
      <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-sm text-muted">
        {same ? 'No change' : <><span className={cx('num font-medium', isNegative(delta) ? 'text-risk-ink' : 'text-teal')}>{formatInr(delta, { sign: true })}</span> from <span className="num">{formatInr(from, { sign: signed })}</span></>}
      </p>
    </div>
  )
}

function Results({ twin, now, after }: { twin: Twin; now: TwinState; after: TwinState }) {
  const pairs = after.stress.scenarios.map((s) => ({ s, before: now.stress.scenarios.find((x) => x.name === s.name)! }))
  const before = describe(AFFORDABILITY, now.affordability.status)
  const then = describe(AFFORDABILITY, after.affordability.status)
  return (
    <>
      <section aria-label="Before and after" className="grid grid-cols-2 gap-4 2xl:grid-cols-4">
        <Figure label="Income this month" from={now.month.income} to={after.month.income} testId="twin-income" />
        <Figure label="Cash flow this month" from={now.month.cash_flow} to={after.month.cash_flow} testId="twin-cash-flow" signed />
        <Figure label="Savings after the month" from={now.month.savings_after} to={after.month.savings_after} testId="twin-savings" />
        <Figure label="Maximum affordable EMI" from={now.affordability.maximum_affordable_emi} to={after.affordability.maximum_affordable_emi} testId="twin-max-emi" />
      </section>
      <ChartCard title="Stress scenarios, now and simulated" subtitle="Cash above or below the required buffer" rows={pairs} columns={[
        { header: 'Scenario', cell: ({ s }) => humanise(s.name) }, { header: 'Now', align: 'right', cell: ({ before: b }) => formatInr(b.cash_above_buffer, { sign: true }) },
        { header: 'Simulated', align: 'right', cell: ({ s }) => formatInr(s.cash_above_buffer, { sign: true }) },
        { header: 'Result', wide: true, cell: ({ s }) => { const d = describe(SCENARIO, s.status); return <StatusBadge tone={d.tone}>{d.label}</StatusBadge> } },
      ]}>
        <PairedBars label="Cash above the buffer, now and simulated" names={['Now', 'Simulated']} data={pairs.map(({ s, before: b }) => ({ name: humanise(s.name), a: b.cash_above_buffer, b: s.cash_above_buffer }))} />
      </ChartCard>
      <Card title="What changed">
        <div className="space-y-3 text-sm leading-relaxed">
          <p data-testid="twin-explanation">{withRupees(twin.explanation)}</p>
          {after.month.unfunded_gap !== '0.00' && <Notice tone="risk" title={`${formatInr(after.month.unfunded_gap)} is not covered by income or savings`} />}
          <div className="flex flex-wrap items-center gap-2 text-muted">Proposed EMI: <StatusBadge tone={before.tone}>{before.label}</StatusBadge><ArrowRight className="size-3.5" aria-label="to" /><StatusBadge tone={then.tone}>{then.label}</StatusBadge></div>
          <p className="text-muted">{withRupees(after.affordability.explanation)}</p>
          <p className="text-muted">{after.stress.explanation}</p>
        </div>
      </Card>
    </>
  )
}

function TwinWorkbench({ id, income }: { id: string; income: Income }) {
  const [inputs, setInputs] = useState(START)
  const [applied, setApplied] = useState(START)
  const [errors, setErrors] = useState<Record<string, string | undefined>>({})
  const twin = useSimulation(toRequest(id, applied))
  const { ref, reveal } = useReveal()
  const sources = income.sources.filter((s) => s.source_id)
  const set = <K extends keyof Inputs>(key: K) => (value: Inputs[K]) => setInputs((v) => ({ ...v, [key]: value }))

  function run(next: Inputs) {
    const found: Record<string, string | undefined> = {
      decrease: numberError(next.decrease, 100, { decimals: true }), days: numberError(next.days, WORKING_DAYS),
      expense: amountError(next.expense, { zero: true }), monthly: amountError(next.monthly, { zero: true }),
      ...Object.fromEntries(Object.entries(next.payouts).map(([k, v]) => [`payout:${k}`, numberError(v, 100, { decimals: true })])),
    }
    setInputs(next)
    setErrors(found)
    if (!noErrors(found)) return
    setApplied(next)
    reveal()
  }
  const pending = JSON.stringify(inputs) !== JSON.stringify(applied)

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[360px_minmax(0,1fr)]">
      <Card title="What if…" subtitle="The real profile never changes">
        <form noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); run(inputs) }} className="space-y-5">
          <div>
            <p className="mb-1.5 text-sm font-medium text-navy">Quick examples</p>
            <div className="flex flex-wrap gap-2">
              {['10', '20', '30'].map((pct) => <Button key={pct} variant="secondary" className="px-3" onClick={() => run({ ...START, decrease: pct })}>Income −{pct}%</Button>)}
            </div>
          </div>
          <SliderField label="Income decrease" unit="%" max={100} step={5} value={inputs.decrease} onChange={set('decrease')} error={errors.decrease} />
          <SliderField label="Days without work" unit="days" max={WORKING_DAYS} value={inputs.days} onChange={set('days')} error={errors.days} hint={`Out of ${WORKING_DAYS} working days in the month`} />
          <AmountField label="Unexpected expense, once (₹)" value={inputs.expense} onChange={set('expense')} error={errors.expense} />
          <AmountField label="Extra monthly expenses (₹)" value={inputs.monthly} onChange={set('monthly')} error={errors.monthly} />
          {sources.length > 0 && (
            <details className="rounded-xl border border-line px-3 py-2.5" open={Object.keys(errors).some((k) => k.startsWith('payout:') && errors[k]) || undefined}>
              <summary className="text-sm font-medium text-navy">Lower payouts from one source</summary>
              <div className="mt-3 space-y-4">
                {sources.map((s) => <SliderField key={s.source_id} label={s.source_name} unit="%" max={100} step={5} value={inputs.payouts[s.source_id!] ?? '0'} onChange={(v) => set('payouts')({ ...inputs.payouts, [s.source_id!]: v })} error={errors[`payout:${s.source_id}`]} hint={`${s.share_pct}% of gross earnings`} />)}
              </div>
            </details>
          )}
          <Choices legend="How long does it last?" name="duration" value={inputs.duration} onChange={set('duration')} options={[
            { value: 'one_month', label: 'One month', hint: 'The longer-term estimate stays the same' }, { value: 'lasting', label: 'Lasting change', hint: 'Affordability is recalculated' },
          ]} />
          <div className="flex gap-2">
            <Button type="submit" busy={twin.isFetching} className="flex-1">Run simulation</Button>
            <Button variant="secondary" onClick={() => run(START)}>Reset</Button>
          </div>
          {pending && !twin.isFetching && <p className="text-sm text-amber-ink">Changes not applied yet. Run the simulation to update the results.</p>}
        </form>
      </Card>
      <div ref={ref} className="min-w-0 scroll-mt-20 space-y-6" aria-busy={twin.isFetching}>
        <p role="status" className="sr-only">{twin.isFetching ? 'Simulating' : twin.data ? 'Simulation results are up to date' : ''}</p>
        {twin.isPending ? <LoadingState label="Simulating" /> : twin.isError ? <Card><ErrorState error={twin.error} onRetry={() => twin.refetch()} /></Card>
          : twin.data.current && twin.data.simulated ? <Results twin={twin.data} now={twin.data.current} after={twin.data.simulated} />
          : <Notice tone="neutral" title="Not enough history to simulate">{twin.data.explanation}</Notice>}
      </div>
    </div>
  )
}

export function DigitalTwin() {
  const id = useParams().id!
  const income = useIncome(id)
  return (
    <>
      <ApplicantHeader id={id} title="Financial Digital Twin" />
      <Loaded query={income}>{(i) => <TwinWorkbench key={id} id={id} income={i} />}</Loaded>
    </>
  )
}
