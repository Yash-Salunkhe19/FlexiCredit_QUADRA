import { ArrowRight, Loader2, RotateCcw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useIncome, useSimulation } from '@/api/hooks'
import type { TwinRequest, TwinState } from '@/api/types'
import { PairedBars } from '@/components/charts'
import { AmountField, SliderField } from '@/components/fields'
import { cx, LoadingState, Notice, StatusBadge } from '@/components/ui'
import { formatInr, isNegative, type Money } from '@/lib/format'
import { AFFORDABILITY, describe } from '@/lib/status'
import { amountError, noErrors, numberError } from '@/lib/validate'
import { useI18n } from '../i18n'
import { EngineNote, Failed, Go, Panel, Pills, Title, useMe, word } from '../parts'

const WORKING_DAYS = 26 // sent with every request, so the slider and the engine use the same month length
type Duration = NonNullable<TwinRequest['duration']>
type Inputs = { decrease: string; days: string; expense: string; payouts: Record<string, string>; duration: Duration }
const START: Inputs = { decrease: '0', days: '0', expense: '0', payouts: {}, duration: 'lasting' }
const some = (v: string) => Number(v) > 0
const isChanged = (v: Inputs) => some(v.decrease) || some(v.days) || some(v.expense) || Object.values(v.payouts).some(some)

const toRequest = (id: string, v: Inputs) => ({
  worker_id: id, income_decrease_pct: v.decrease, days_without_work: Number(v.days), working_days_per_month: WORKING_DAYS,
  unexpected_expense: v.expense, payout_reductions_pct: Object.fromEntries(Object.entries(v.payouts).filter(([, pct]) => some(pct))), duration: v.duration,
})

function Testing({ inputs, names }: { inputs: Inputs; names: Map<string, string> }) {
  const { t } = useI18n()
  const items = [
    some(inputs.decrease) && t.sim.tIncome(inputs.decrease), some(inputs.days) && t.sim.tDays(inputs.days), some(inputs.expense) && t.sim.tExpense(formatInr(inputs.expense)),
    ...Object.entries(inputs.payouts).map(([id, pct]) => some(pct) && t.sim.tPayout(names.get(id) ?? id, pct)),
    inputs.duration === 'lasting' ? t.sim.tLasting : t.sim.tOneMonth,
  ].filter((x): x is string => !!x)
  return (
    <section aria-label={t.sim.testing} className="rounded-3xl bg-navy p-5 text-white">
      <h2 className="text-sm font-medium text-white/80">{t.sim.testing}</h2>
      <ul className="mt-2 flex flex-wrap gap-2">{items.map((x) => <li key={x} className="rounded-full bg-white/15 px-3 py-1.5 text-sm font-medium">{x}</li>)}</ul>
    </section>
  )
}

function Compared({ now, then }: { now: TwinState; then: TwinState }) {
  const { t } = useI18n()
  const rows: { label: string; a: Money; b: Money; id: string }[] = [
    { label: t.sim.income, a: now.month.income, b: then.month.income, id: 'income' },
    { label: t.sim.cash, a: now.month.cash_flow, b: then.month.cash_flow, id: 'cash' },
    { label: t.sim.savings, a: now.month.savings_after, b: then.month.savings_after, id: 'savings' },
    { label: t.sim.emi, a: now.affordability.maximum_affordable_emi, b: then.affordability.maximum_affordable_emi, id: 'emi' },
  ]
  const badge = (s: TwinState) => <StatusBadge tone={describe(AFFORDABILITY, s.affordability.status).tone}>{word(t.codes.affordability, s.affordability.status)}</StatusBadge>
  return (
    <Panel title={t.sim.compare}>
      <PairedBars height={220} sign={false} label={t.sim.compare} names={[t.sim.now, t.sim.then]}
        data={rows.filter((r) => r.id !== 'cash').map((r) => ({ name: { income: t.terms.earnings, savings: t.home.savings, emi: 'EMI' }[r.id]!, a: r.a, b: r.b }))} />
      <table className="mt-5 w-full">
        <caption className="sr-only">{t.sim.compare}</caption>
        <thead><tr className="border-b border-line text-sm text-muted"><th scope="col" className="py-2 text-left font-medium">{t.sim.measure}</th><th scope="col" className="px-2 py-2 text-right font-medium">{t.sim.now}</th><th scope="col" className="py-2 text-right font-medium">{t.sim.then}</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b border-line">
              <th scope="row" className="py-3 pr-2 text-left text-sm font-normal leading-snug text-ink">{r.label}</th>
              <td data-testid={`now-${r.id}`} className="num whitespace-nowrap px-2 py-3 text-right text-muted">{formatInr(r.a)}</td>
              <td data-testid={`then-${r.id}`} className={cx('num whitespace-nowrap py-3 text-right text-lg font-semibold', isNegative(r.b) ? 'text-risk-ink' : 'text-navy')}>{formatInr(r.b)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3 className="mt-4 text-sm font-medium text-ink">{t.sim.condition}</h3>
      <dl className="mt-2 space-y-2 text-sm">
        <div className="flex items-center justify-between gap-3"><dt className="text-muted">{t.sim.now}</dt><dd>{badge(now)}</dd></div>
        <div className="flex items-center justify-between gap-3"><dt className="text-muted">{t.sim.then}</dt><dd data-testid="then-condition">{badge(then)}</dd></div>
      </dl>
    </Panel>
  )
}

function Effect({ now, then, lasting, engine }: { now: TwinState; then: TwinState; lasting: boolean; engine: string }) {
  const { t } = useI18n()
  const [before, after] = [now.affordability.maximum_affordable_emi, then.affordability.maximum_affordable_emi]
  const moved = before !== after
  const gap = then.month.unfunded_gap
  return (
    <Panel title={t.sim.effect}>
      <div className="space-y-3">
        <Notice tone={!moved ? 'good' : after === '0.00' ? 'risk' : 'caution'} title={moved ? t.sim.emiLower(formatInr(before), formatInr(after)) : t.sim.emiSame(formatInr(after))}>{!lasting && t.sim.oneMonthNote}</Notice>
        {gap !== '0.00' && <Notice tone="risk" title={t.sim.gap(formatInr(gap))}>{t.sim.gapHint}</Notice>}
        {now.month.savings_after !== then.month.savings_after && <p className="leading-relaxed">{t.sim.savingsMove(formatInr(now.month.savings_after), formatInr(then.month.savings_after))}</p>}
        <EngineNote text={engine} />
        <Go to="/worker/planner">{t.sim.plan}</Go>
      </div>
    </Panel>
  )
}

/** On phones the result sits below the controls, so the main figure stays in view while they are moved. */
function LiveResult({ now, then, busy }: { now: TwinState; then: TwinState; busy: boolean }) {
  const { t } = useI18n()
  return (
    <div className="sticky bottom-20 z-30 flex items-center justify-between gap-3 rounded-2xl bg-navy px-4 py-3 text-white shadow-lg md:bottom-28 lg:hidden" aria-hidden>
      <span className="text-sm leading-tight text-white/85">{t.sim.emi}</span>
      <span className="num flex shrink-0 items-center gap-2 font-semibold">{busy ? <Loader2 className="size-5 animate-spin" /> : <><span className="font-normal text-white/80">{formatInr(now.affordability.maximum_affordable_emi)}</span><ArrowRight className="size-4" /><span className="text-xl">{formatInr(then.affordability.maximum_affordable_emi)}</span></>}</span>
    </div>
  )
}

export function Simulator() {
  const me = useMe()
  const { t } = useI18n()
  const [search] = useSearchParams()
  const [inputs, setInputs] = useState<Inputs>(() => { const less = search.get('less') ?? ''; return { ...START, decrease: numberError(less, 100) ? '0' : less } })
  const [applied, setApplied] = useState(inputs)
  const sources = (useIncome(me.id).data?.sources ?? []).filter((s) => s.source_id)
  const names = new Map(sources.map((s) => [s.source_id!, s.source_name]))

  const percent = (v: string) => numberError(v, 100, { decimals: true }) && t.errors.upTo('100')
  const errors: Record<string, string | undefined> = {
    decrease: percent(inputs.decrease), days: numberError(inputs.days, WORKING_DAYS) && t.errors.upTo(String(WORKING_DAYS)), expense: amountError(inputs.expense, { zero: true }) && t.errors.amount,
    ...Object.fromEntries(Object.entries(inputs.payouts).map(([k, v]) => [`payout:${k}`, percent(v)])),
  }
  const valid = noErrors(errors)
  // Runs by itself once the controls have been still for a moment.
  useEffect(() => {
    if (!valid) return
    const timer = setTimeout(() => setApplied(inputs), 350)
    return () => clearTimeout(timer)
  }, [inputs, valid])

  const query = useSimulation(toRequest(me.id, applied))
  const busy = query.isFetching || applied !== inputs
  const set = <K extends keyof Inputs>(key: K) => (value: Inputs[K]) => setInputs((v) => ({ ...v, [key]: value }))
  const changed = isChanged(applied)
  const { current: now, simulated: then } = query.data ?? {}

  return (
    <>
      <Title subtitle={t.sim.subtitle}>{t.sim.title}</Title>
      {query.data && !now ? <Panel><p>{t.sim.needMonths}</p></Panel> : (
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <Panel title={t.sim.controls} action={isChanged(inputs) && <button type="button" onClick={() => setInputs(START)} className="-my-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-teal hover:underline"><RotateCcw className="size-4" aria-hidden />{t.sim.reset}</button>}>
            <div className="space-y-6">
              <div className="rounded-full bg-canvas"><Pills fill legend={t.sim.quick} name="quick" value={inputs.decrease} onChange={set('decrease')} options={['0', '10', '20', '30'].map((v) => ({ value: v, label: v === '0' ? '0%' : `−${v}%` }))} /></div>
              <SliderField label={t.sim.decrease} sliderWord={t.sim.slider} unit="%" max={100} step={5} value={inputs.decrease} onChange={set('decrease')} error={errors.decrease} />
              <SliderField label={t.sim.days} sliderWord={t.sim.slider} unit={t.sim.daysUnit} max={WORKING_DAYS} value={inputs.days} onChange={set('days')} error={errors.days} hint={t.sim.daysHint(String(WORKING_DAYS))} />
              <AmountField label={t.sim.expense} value={inputs.expense} onChange={set('expense')} error={errors.expense} />
              {sources.length > 0 && (
                <details className="rounded-2xl border border-line px-4 py-1">
                  <summary className="min-h-11 py-2.5 text-sm font-medium text-navy">{t.sim.payouts}</summary>
                  <div className="space-y-4 pb-3">
                    {sources.map((s) => <SliderField key={s.source_id} label={s.source_name} sliderWord={t.sim.slider} unit="%" max={100} step={5} value={inputs.payouts[s.source_id!] ?? '0'} onChange={(v) => set('payouts')({ ...inputs.payouts, [s.source_id!]: v })} error={errors[`payout:${s.source_id}`]} />)}
                  </div>
                </details>
              )}
              <div><p className="mb-2 text-sm font-medium text-navy" aria-hidden>{t.sim.duration}</p>
                <div className="rounded-full bg-canvas"><Pills fill legend={t.sim.duration} name="duration" value={inputs.duration} onChange={set('duration')} options={[{ value: 'lasting', label: t.sim.lasting }, { value: 'one_month', label: t.sim.oneMonth }]} /></div>
              </div>
            </div>
          </Panel>
          <div className="space-y-5" aria-busy={busy}>
            <p role="status" className="sr-only">{busy ? t.sim.running : query.data ? t.sim.ready : ''}</p>
            {changed && <Testing inputs={applied} names={names} />}
            {query.isPending ? <LoadingState label={t.sim.running} /> : query.isError ? <Panel><Failed error={query.error} onRetry={() => query.refetch()} /></Panel>
              : !changed ? <Panel><p className="py-6 text-center text-muted">{t.sim.start}</p></Panel>
              : now && then && (
                <div className={cx('space-y-5 transition-opacity', busy && 'opacity-50')} aria-busy={busy}>
                  <Effect now={now} then={then} lasting={applied.duration === 'lasting'} engine={query.data.explanation} />
                  <Compared now={now} then={then} />
                </div>
              )}
          </div>
        </div>
      )}
      {changed && !query.isError && now && then && <LiveResult now={now} then={then} busy={busy} />}
    </>
  )
}
