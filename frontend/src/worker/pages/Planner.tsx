import { CircleAlert, CircleCheck, Star } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useRepaymentPlan } from '@/api/hooks'
import type { Repayment, RepaymentRequest } from '@/api/types'
import { AmountField } from '@/components/fields'
import { cx, LoadingState, Notice, StatusBadge } from '@/components/ui'
import { change, formatInr, isNegative, plot, toInput } from '@/lib/format'
import { amountError, noErrors, numberError } from '@/lib/validate'
import { useI18n } from '../i18n'
import { EngineNote, Failed, Pair, Panel, Pills, Title, useMe } from '../parts'

type Constraint = NonNullable<RepaymentRequest['constraint']>
type Option = Repayment['plan']['options'][number]
const LIMITS: Constraint[] = ['conservative', 'lean', 'severe']
const size = (v: string) => v.replace('-', '')

function Durations({ plan, chosen, onChoose }: { plan: Repayment['plan']; chosen: Option; onChoose: (months: number) => void }) {
  const { t } = useI18n()
  return (
    <Panel title={t.plan.durations} subtitle={t.plan.durationsHint}>
      <fieldset>
        <legend className="sr-only">{t.plan.durations}</legend>
        <div className="grid grid-cols-2 gap-3">
          {plan.options.map((o) => {
            const fits = o.fits.includes(plan.constraint)
            const on = o === chosen
            return (
              <label key={o.tenure_months} className={cx('relative flex min-w-0 cursor-pointer flex-col gap-1 rounded-2xl border-2 p-3 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-teal', on ? 'border-teal bg-mint' : 'border-line hover:bg-canvas')}>
                <input type="radio" name="tenure" checked={on} onChange={() => onChoose(o.tenure_months)} className="absolute inset-0 cursor-pointer opacity-0" />
                <span className="font-medium text-navy">{t.plan.months(String(o.tenure_months))}</span>
                <span className="num text-xl font-semibold text-navy">{formatInr(o.emi)}</span>
                <span className="text-sm text-muted">{t.plan.perMonth}</span>
                <span className={cx('mt-1 flex items-start gap-1 text-sm font-medium', fits ? 'text-teal' : 'text-risk-ink')}>{fits ? <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden /> : <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />}{fits ? t.plan.fits : t.plan.above}</span>
                {o.tenure_months === plan.recommended_tenure_months && <span className="flex items-center gap-1 text-sm font-medium text-teal"><Star className="size-4" aria-hidden />{t.plan.suggested}</span>}
              </label>
            )
          })}
        </div>
      </fieldset>
    </Panel>
  )
}

function Dates({ plan, day, onChoose }: { plan: Repayment['plan']; day: number; onChoose: (day: number) => void }) {
  const { t } = useI18n()
  return (
    <Panel title={t.plan.dates} subtitle={t.plan.datesHint}>
      <fieldset>
        <legend className="sr-only">{t.plan.dates}</legend>
        <div className="space-y-1">
          {plan.due_dates.toSorted((a, b) => a.day - b.day).map((d) => (
            <label key={d.day} className={cx('relative block cursor-pointer rounded-2xl border-2 px-3 py-2.5 has-focus-visible:outline-2 has-focus-visible:outline-teal', d.day === day ? 'border-teal bg-mint' : 'border-transparent hover:bg-canvas')}>
              <input type="radio" name="day" checked={d.day === day} onChange={() => onChoose(d.day)} className="absolute inset-0 cursor-pointer opacity-0" />
              <span className="flex items-baseline justify-between gap-3">
                <span className="font-medium text-navy">{t.plan.dayOf(String(d.day))}{d.day === plan.recommended_due_day && <span className="ml-2 inline-flex items-center gap-1 text-sm text-teal"><Star className="size-3.5" aria-hidden />{t.plan.suggested}</span>}</span>
                <span className="num shrink-0 font-semibold text-navy">{formatInr(d.average_income_before)}</span>
              </span>
              <span className="mt-1.5 block h-2 rounded-full bg-line" aria-hidden><span className="block h-full rounded-full bg-series-1" style={{ width: `${Math.min(100, plot(d.share_of_monthly_income_pct))}%` }} /></span>
              <span className="mt-1 block text-sm text-muted">{t.plan.share(d.share_of_monthly_income_pct)}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </Panel>
  )
}

function Chosen({ option, suggested, day }: { option: Option; suggested?: Option; day: number | null }) {
  const { t } = useI18n()
  const over = isNegative(option.headroom)
  const interest = suggested && change(suggested.total_interest, option.total_interest)
  const monthly = suggested && change(suggested.emi, option.emi)
  return (
    <Panel title={t.plan.chosen}>
      <p className="text-muted">{t.plan.instalment}</p>
      <p data-testid="plan-emi" className="num text-4xl font-semibold tracking-tight text-navy">{formatInr(option.emi)}</p>
      <dl className="mt-3 divide-y divide-line">
        <Pair label={t.plan.duration} value={t.plan.months(String(option.tenure_months))} testId="plan-duration" />
        {day != null && <Pair label={t.plan.dueDay} value={t.plan.dayOf(String(day))} testId="plan-day" />}
        <Pair label={t.plan.total} value={formatInr(option.total_repayment)} testId="plan-total" />
        <Pair label={t.plan.interest} value={formatInr(option.total_interest)} testId="plan-interest" />
        <Pair label={over ? t.plan.over : t.plan.left} value={formatInr(size(option.headroom))} tone={over ? 'risk' : 'good'} testId="plan-headroom" />
      </dl>
      <h3 className="mt-5 font-semibold text-navy">{t.plan.tradeOff}</h3>
      {suggested && option !== suggested && interest && monthly && <p className="mt-2 leading-relaxed">{isNegative(monthly) ? t.plan.longer(formatInr(interest), formatInr(size(monthly))) : t.plan.shorter(formatInr(size(interest)), formatInr(monthly))}</p>}
      <ul className="mt-2 space-y-2">
        {(['normal', 'lean', 'severe'] as const).map((s) => {
          const value = option.scenario_positions[s]
          if (value == null) return null
          const short = isNegative(value)
          return <li key={s} data-testid={`plan-${s}`}><Notice tone={short ? 'caution' : 'good'}>{(short ? t.plan.scenarioShort : t.plan.scenarioOk)(t.plan.scenarios[s], formatInr(size(value)))}</Notice></li>
        })}
      </ul>
    </Panel>
  )
}

function Results({ data }: { data: Repayment }) {
  const { t } = useI18n()
  const { plan } = data
  const [months, setMonths] = useState<number | null>(null)
  const [day, setDay] = useState<number | null>(null)
  const suggested = plan.options.find((o) => o.tenure_months === plan.recommended_tenure_months)
  const chosen = plan.options.find((o) => o.tenure_months === months) ?? suggested ?? plan.options.at(-1)
  const dueDay = day ?? plan.recommended_due_day
  if (!chosen) return null
  return (
    <>
      {!suggested && <Notice tone="risk" title={t.plan.noneFits}>{plan.amount_that_would_fit && /[1-9]/.test(plan.amount_that_would_fit) ? t.plan.fitAmount(formatInr(plan.amount_that_would_fit)) : t.plan.noAmount}</Notice>}
      <Durations plan={plan} chosen={chosen} onChoose={setMonths} />
      <Chosen option={chosen} suggested={suggested} day={dueDay} />
      {plan.instalments.map((i) => (
        <Panel key={i.emi} title={t.plan.ownTitle}>
          <p className="mb-3 leading-relaxed">{i.months_needed == null ? t.plan.ownNever(formatInr(i.emi)) : t.plan.ownResult(formatInr(i.emi), String(i.months_needed), formatInr(i.total_interest))}</p>
          <StatusBadge tone={i.fits.includes(plan.constraint) ? 'good' : 'risk'}>{i.fits.includes(plan.constraint) ? t.plan.fits : t.plan.above}</StatusBadge>
        </Panel>
      ))}
      {dueDay != null && <Dates plan={plan} day={dueDay} onChoose={setDay} />}
      <Panel><EngineNote text={plan.explanation} /></Panel>
    </>
  )
}

export function Planner() {
  const me = useMe()
  const { t } = useI18n()
  // Loan terms start as the backend's own values; null means "not edited".
  const [principal, setPrincipal] = useState<string | null>(null)
  const [rate, setRate] = useState<string | null>(null)
  const [own, setOwn] = useState('')
  const [constraint, setConstraint] = useState<Constraint>('conservative')
  const [request, setRequest] = useState<Partial<RepaymentRequest> & { worker_id: string }>({ worker_id: me.id })

  const errors = {
    principal: principal != null && amountError(principal) ? t.errors.amountAbove : undefined,
    rate: rate != null && numberError(rate, 100, { decimals: true }) ? t.errors.upTo('100') : undefined,
    own: own && amountError(own) ? t.errors.amountAbove : undefined,
  }
  const valid = noErrors(errors)
  useEffect(() => {
    if (!valid) return
    const timer = setTimeout(() => setRequest({ worker_id: me.id, constraint, ...(principal != null && { principal }), ...(rate != null && { annual_rate_pct: rate }), ...(own && { instalments: [own] }) }), 400)
    return () => clearTimeout(timer)
  }, [me.id, principal, rate, own, constraint, valid])

  const query = useRepaymentPlan(request)
  const data = query.data
  const missing = data?.plan.status === 'insufficient_data'
  return (
    <>
      <Title back="/worker" subtitle={t.plan.subtitle}>{t.plan.title}</Title>
      {missing ? <Panel><p>{t.plan.needMonths}</p></Panel> : (
        <>
          <div className="rounded-2xl bg-white"><Notice tone="neutral">{t.plan.hypothetical}</Notice></div>
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <Panel title={t.plan.yourLoan}>
              <div className="space-y-5">
                <AmountField label={t.plan.amount} value={principal ?? toInput(data?.principal)} onChange={setPrincipal} error={errors.principal} hint={principal == null && data?.principal_basis === 'derived_from_proposed_emi' ? t.plan.amountHint : undefined} />
                <AmountField label={t.plan.rate} value={rate ?? toInput(data?.annual_rate_pct)} onChange={setRate} error={errors.rate} />
                <AmountField label={t.plan.own} value={own} onChange={setOwn} error={errors.own} hint={t.plan.ownHint} />
                <div>
                  <p className="mb-2 text-sm font-medium text-navy" aria-hidden>{t.plan.within}</p>
                  <Pills legend={t.plan.within} name="within" value={constraint} onChange={setConstraint} options={LIMITS.map((c) => ({ value: c, label: t.plan.limits[c] }))} />
                  {data && <p data-testid="plan-limit" className="mt-3 text-sm text-muted">{t.plan.limitIs(formatInr(data.plan.emi_limit))}</p>}
                </div>
              </div>
            </Panel>
            <div className={cx('min-w-0 space-y-5 transition-opacity', query.isFetching && data && 'opacity-50')} aria-busy={query.isFetching}>
              {query.isPending ? <LoadingState label={t.common.loading} /> : query.isError ? <Panel><Failed error={query.error} onRetry={() => query.refetch()} /></Panel> : <Results data={query.data} />}
            </div>
          </div>
        </>
      )}
    </>
  )
}
