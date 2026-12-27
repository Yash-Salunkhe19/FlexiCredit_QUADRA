import { useAffordability, useIncome } from '@/api/hooks'
import type { Affordability } from '@/api/types'
import { FormulaBreakdown } from '@/components/FormulaBreakdown'
import { Notice, StatusBadge } from '@/components/ui'
import { formatInr, isNegative } from '@/lib/format'
import { AFFORDABILITY, describe } from '@/lib/status'
import { useI18n } from '../i18n'
import { Explained, Go, Loaded, Pair, Panel, Title, useMe, word } from '../parts'

function Missing() {
  const me = useMe()
  const { t } = useI18n()
  const income = useIncome(me.id)
  return (
    <Panel title={t.readiness.missingTitle}>
      <p className="leading-relaxed">{t.readiness.missingText}</p>
      {income.data && <p className="mt-3 font-medium text-navy">{t.readiness.soFar(String(income.data.months_observed))}</p>}
    </Panel>
  )
}

function Planned({ a }: { a: Affordability }) {
  const { t } = useI18n()
  const short = isNegative(a.repayment_headroom)
  return (
    <Panel title={t.readiness.plannedTitle}>
      {a.proposed_emi ? (
        <>
          <StatusBadge tone={describe(AFFORDABILITY, a.status).tone}>{word(t.codes.affordability, a.status)}</StatusBadge>
          <dl className="mt-2 divide-y divide-line">
            <Pair label={t.terms.planned} value={formatInr(a.proposed_emi)} testId="ready-planned" />
            {a.repayment_headroom && <Pair label={short ? t.terms.short : t.terms.left} value={formatInr(a.repayment_headroom.replace('-', ''))} tone={short ? 'risk' : 'good'} testId="ready-left" />}
          </dl>
        </>
      ) : <p className="text-muted">{t.readiness.noPlanned}</p>}
    </Panel>
  )
}

function Result({ a }: { a: Affordability }) {
  const { t } = useI18n()
  if (a.maximum_affordable_emi == null) return <Missing />
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <div className="space-y-5">
        <section className="rounded-3xl bg-navy p-6 text-white">
          <p className="text-white/80">{t.terms.maximum}</p>
          <p data-testid="ready-max-emi" className="num mt-1 text-5xl font-semibold tracking-tight">{formatInr(a.maximum_affordable_emi)}</p>
          <p className="mt-3 text-sm text-white/80">{t.home.estimateOnly}</p>
        </section>
        {isNegative(a.formula_result) && <Notice tone="risk">{t.readiness.noRoom(formatInr(a.monthly_shortfall))}</Notice>}
        <Panel title={t.readiness.howTitle} subtitle={t.readiness.howHint}>
          <FormulaBreakdown a={a} labels={{ income: t.readiness.income, expenses: t.readiness.expenses, emi: t.readiness.emis, buffer: t.readiness.buffer, result: t.readiness.result }} />
        </Panel>
      </div>
      <div className="space-y-5">
        <Planned a={a} />
        <Explained title={t.readiness.meaning} codes={['maximum_emi', 'no_capacity', 'within_maximum', 'at_maximum', 'exceeds_maximum']} />
        <Explained caution title={t.readiness.keepInMind} codes={['risk_scenario_new_emi', 'risk_scenario_existing', 'risk_low_savings', 'risk_volatile_income', 'risk_data_quality', 'limitation']} />
        <div className="grid gap-2">
          <Go to="/worker/planner">{t.readiness.compare}</Go>
          <Go quiet to="/worker/simulator">{t.readiness.tryChange}</Go>
        </div>
      </div>
    </div>
  )
}

export function Readiness() {
  const me = useMe()
  const { t } = useI18n()
  const query = useAffordability(me.id)
  return (
    <>
      <Title back="/worker" subtitle={t.readiness.subtitle}>{t.readiness.title}</Title>
      <Loaded query={query}>{(a) => <Result a={a} />}</Loaded>
    </>
  )
}
