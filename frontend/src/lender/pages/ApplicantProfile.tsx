import { useParams } from 'react-router'
import { useAffordability, useAlerts, useCashFlow, useCleaning, useIncome, useResilience, useWorker } from '@/api/hooks'
import { AlertList } from '@/components/AlertList'
import { ChartCard, MonthlyLines } from '@/components/charts'
import { ResilienceGauge } from '@/components/ResilienceGauge'
import { Card, ErrorState, Loaded, LoadingState, Metric, Notice } from '@/components/ui'
import { formatInr, formatMonth, withRupees } from '@/lib/format'
import { ApplicantHeader } from '../ApplicantHeader'
import { DataQualityCard } from '../DataQualityCard'
import { EarningsTrend, PayoutGaps, SourceMix, Volatility } from '../IncomePanels'
import { RunAssessment } from '../RunAssessment'
import { TransactionsCard } from '../TransactionsCard'

export function ApplicantProfile() {
  const id = useParams().id!
  const worker = useWorker(id)
  // The figures load alongside the worker record instead of waiting for it; an unknown applicant shows one error.
  if (worker.isError) return <ErrorState error={worker.error} onRetry={() => worker.refetch()} />
  return <Profile key={id} id={id} found={worker.isSuccess} />
}

function Profile({ id, found }: { id: string; found: boolean }) {
  const income = useIncome(id)
  const affordability = useAffordability(id)
  const flow = useCashFlow(id)
  const cleaning = useCleaning(id)
  const resilience = useResilience(id)
  const alerts = useAlerts(id, 'en', true)
  // Until the applicant is known to exist, a failed figure may only mean the applicant does not.
  if (!found && [income, affordability, flow, cleaning, resilience, alerts].some((q) => q.isError)) return <LoadingState />
  return (
    <>
      <ApplicantHeader id={id} action={<RunAssessment id={id} />} />
      <Loaded query={affordability}>
        {(a) => (
          <>
            {a.status === 'insufficient_data' && <Notice tone="neutral" title="More information is needed">{withRupees(a.explanation)}</Notice>}
            <section aria-label="Key figures" className="card grid grid-cols-2 gap-x-6 gap-y-6 p-5 md:grid-cols-3 xl:grid-cols-6">
              <Metric label="Average net income" value={formatInr(income.data?.average_income)} testId="average" />
              <Metric label="Conservative (P25)" value={formatInr(a.conservative_income)} testId="p25" />
              <Metric label="Essential expenses" value={formatInr(a.essential_expenses)} testId="expenses" />
              <Metric label="Existing EMI" value={formatInr(a.existing_emi)} testId="existing-emi" />
              <Metric label="Liquidity buffer" value={formatInr(a.liquidity_buffer)} testId="buffer" />
              <Metric label="Maximum EMI" value={formatInr(a.maximum_affordable_emi)} tone="good" testId="max-emi" />
            </section>
          </>
        )}
      </Loaded>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Loaded query={income}>{(i) => <><EarningsTrend income={i} /><SourceMix income={i} /></>}</Loaded>
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Loaded query={flow}>
          {(f) => (
            <ChartCard title="Cash flow" subtitle="Net earnings, essential expenses and what was left each month" rows={f.months} columns={[
              { header: 'Month', cell: (m) => formatMonth(m.month) }, { header: 'Net earnings', align: 'right', cell: (m) => formatInr(m.net_income) },
              { header: 'Essentials', align: 'right', cell: (m) => formatInr(m.essential_expenses) }, { header: 'Other spending', align: 'right', cell: (m) => formatInr(m.discretionary_expenses) },
              { header: 'EMIs', align: 'right', cell: (m) => formatInr(m.emi_payments) }, { header: 'Left over', align: 'right', cell: (m) => formatInr(m.net_cash_flow) },
            ]}>
              <MonthlyLines height={300} label="Monthly cash flow" series={[{ key: 'net', name: 'Net earnings' }, { key: 'essential', name: 'Essential expenses' }, { key: 'left', name: 'Left over after expenses and EMIs' }]}
                data={f.months.map((m) => ({ month: formatMonth(m.month), net: m.net_income, essential: m.essential_expenses, left: m.net_cash_flow }))} />
            </ChartCard>
          )}
        </Loaded>
        <Card title="Financial resilience" subtitle="Cushion against a bad month">
          <Loaded query={resilience}>
            {(r) => r.score == null ? <p className="text-sm text-muted">There is not enough history to measure resilience.</p> : (
              <>
                <ResilienceGauge data={r} />
                <ul className="mt-5 space-y-3 text-sm">
                  {r.factors.map((f) => <li key={f.name}><span className="flex justify-between gap-3 font-medium text-navy"><span>{FACTORS[f.name] ?? f.name}</span><span className="num">{f.points} / {f.maximum_points}</span></span><span className="text-muted">{f.detail}</span></li>)}
                </ul>
                <p className="mt-4 border-t border-line pt-3 text-xs text-muted">{r.disclaimer}</p>
              </>
            )}
          </Loaded>
        </Card>
      </div>
      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        <Loaded query={income}>{(i) => <><Volatility income={i} /><PayoutGaps income={i} /></>}</Loaded>
        <Card title="Cash-flow alerts" subtitle="Current and past" className="md:col-span-2 xl:col-span-1"><Loaded query={alerts}>{(d) => <><AlertList alerts={d.alerts} /><p className="mt-3 text-xs text-muted">{d.disclaimer}</p></>}</Loaded></Card>
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        {found ? <TransactionsCard id={id} /> : <LoadingState />}
        <Loaded query={cleaning}>{(c) => <DataQualityCard data={c} />}</Loaded>
      </div>
    </>
  )
}

const FACTORS: Record<string, string> = { savings_cover: 'Savings cover', stress_scenarios: 'Stress scenarios', income_stability: 'Income stability' }
