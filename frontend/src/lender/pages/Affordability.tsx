import { type FormEvent, useState } from 'react'
import { Link, useParams } from 'react-router'
import { useAffordability, useAssessments, useBaseline, useCompareEmis, useExplanation, useStress } from '@/api/hooks'
import type { Affordability as Data } from '@/api/types'
import { AmountBars, DataTable } from '@/components/charts'
import { FormulaBreakdown } from '@/components/FormulaBreakdown'
import { MessageList } from '@/components/Messages'
import { Button, Card, ErrorState, Loaded, Metric, Notice, StatusBadge } from '@/components/ui'
import { formatInr, humanise, isNegative, withRupees } from '@/lib/format'
import { AFFORDABILITY, describe } from '@/lib/status'
import { ApplicantHeader } from '../ApplicantHeader'
import { RunAssessment } from '../RunAssessment'

const LABELS = { income: 'Conservative income', expenses: 'Essential expenses', emi: 'Existing EMI', buffer: 'Liquidity buffer', result: 'Maximum affordable EMI' }

/** Test several EMIs against the backend's maximum. */
function CompareEmis({ id, a }: { id: string; a: Data }) {
  const compare = useCompareEmis()
  const [amount, setAmount] = useState('')
  const [error, setError] = useState('')
  const [tried, setTried] = useState<string[]>([])
  function submit(e: FormEvent) {
    e.preventDefault()
    if (!/^\d{1,9}(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) return setError('Enter an amount above zero, with at most two decimals.')
    setError('')
    const next = [...new Set([...tried, amount])].slice(-6)
    setTried(next)
    setAmount('')
    compare.mutate({ worker_id: id, proposed_emis: [...(a.proposed_emi ? [a.proposed_emi] : []), ...next] })
  }
  return (
    <Card title="Compare other EMI amounts" subtitle="Hypothetical. Nothing is saved.">
      <form onSubmit={submit} noValidate>
        <label htmlFor="try-emi" className="text-sm font-medium text-navy">Monthly EMI (₹)</label>
        <div className="mt-1.5 flex gap-2">
          <input id="try-emi" inputMode="decimal" autoComplete="off" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={!!error} aria-describedby={error ? 'try-emi-error' : undefined} className="h-10 w-full min-w-0 rounded-xl border border-line px-3" />
          <Button type="submit" busy={compare.isPending}>Compare</Button>
        </div>
        {error && <p id="try-emi-error" role="alert" className="mt-2 text-sm text-risk-ink">{error}</p>}
      </form>
      {compare.isError && <ErrorState error={compare.error} />}
      {compare.data && (
        <div className="mt-4">
          <DataTable caption="EMI comparison" rows={compare.data.comparisons} columns={[
            { header: 'EMI', align: 'right', cell: (c) => formatInr(c.proposed_emi) },
            { header: 'Headroom', align: 'right', cell: (c) => formatInr(c.repayment_headroom, { sign: true }) },
            { header: 'Result', cell: (c) => { const s = describe(AFFORDABILITY, c.status); return <StatusBadge tone={s.tone}>{s.label}</StatusBadge> } },
          ]} />
        </div>
      )}
    </Card>
  )
}

function Baseline({ id }: { id: string }) {
  const baseline = useBaseline(id)
  return (
    <Card title="Average-income baseline" subtitle="Same formula, different income figure">
      <Loaded query={baseline}>
        {(b) => (
          <>
            {b.status === 'ok' && <AmountBars rows={[{ label: 'Maximum EMI using average income', amount: b.average_based_maximum_emi, tone: 'muted' }, { label: 'Maximum EMI using conservative income', amount: b.flexicredit_maximum_emi }]} />}
            <p className="mt-4 text-sm leading-relaxed text-muted">{withRupees(b.explanation)}</p>
          </>
        )}
      </Loaded>
    </Card>
  )
}

function Recommendations({ id }: { id: string }) {
  const history = useAssessments(id)
  const explanation = useExplanation(history.data?.items[0]?.id)
  return (
    <Card title="Recommendations" subtitle="From the latest saved assessment" action={history.data?.items[0] && <Link to={`/lender/explainability/${id}`} className="text-sm font-medium text-teal hover:underline">Full report</Link>}>
      <Loaded query={history}>
        {(h) => h.items.length ? <Loaded query={explanation}>{(e) => <MessageList items={e.recommendations} />}</Loaded> : <div className="space-y-3 text-sm text-muted"><p>No assessment has been saved yet.</p><RunAssessment id={id} variant="secondary" /></div>}
      </Loaded>
    </Card>
  )
}

export function Affordability() {
  const id = useParams().id!
  const affordability = useAffordability(id)
  const stress = useStress(id)
  const short = stress.data?.scenarios.filter((s) => isNegative(s.cash_above_buffer)) ?? []
  return (
    <>
      <ApplicantHeader id={id} title="Affordability Assessment" />
      <Loaded query={affordability}>
        {(a) => {
          const s = describe(AFFORDABILITY, a.status)
          // Amber when the engine's own stress test finds a shortfall, even though the proposal fits the estimate.
          const tone = s.tone === 'good' && short.length ? 'caution' : s.tone
          const over = isNegative(a.repayment_headroom)
          return (
            <div key={id} className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
              <div className="min-w-0 space-y-6">
                {a.status === 'insufficient_data' ? <Notice tone="neutral" title="Not enough evidence for an estimate">{withRupees(a.explanation)}</Notice> : (
                  <Card title="How the maximum is reached" subtitle="Conservative income, less essential expenses, existing EMI and the buffer">
                    <FormulaBreakdown a={a} labels={LABELS} />
                    {a.monthly_shortfall !== '0.00' && <p className="mt-4 text-sm text-muted">The result is below zero, so the maximum affordable EMI is ₹0.</p>}
                  </Card>
                )}
                {a.maximum_affordable_emi != null && a.proposed_emi && (
                  <Card title="Proposed EMI against the maximum">
                    <AmountBars rows={[{ label: 'Maximum affordable EMI', amount: a.maximum_affordable_emi }, { label: 'Proposed EMI', amount: a.proposed_emi, tone: over ? 'risk' : 'muted' }, { label: over ? 'Above the maximum by' : 'Repayment headroom', amount: a.repayment_headroom?.replace('-', '') , tone: over ? 'risk' : tone === 'caution' ? 'caution' : 'main' }]} />
                  </Card>
                )}
                <Baseline id={id} />
              </div>
              <div className="min-w-0 space-y-6 max-xl:order-first">
                <Card>
                  <div className="space-y-5">
                    <Metric size="lg" label="Maximum affordable EMI" value={formatInr(a.maximum_affordable_emi)} testId="max-emi" note="An estimate, not a guarantee" />
                    <div className="grid grid-cols-2 gap-4 border-t border-line pt-5">
                      <Metric label="Proposed EMI" value={formatInr(a.proposed_emi)} testId="proposed-emi" />
                      <Metric label="Headroom" value={formatInr(a.repayment_headroom)} tone={a.repayment_headroom ? tone : undefined} testId="headroom" />
                    </div>
                    <StatusBadge tone={tone}>{s.label}</StatusBadge>
                    <p className="text-sm leading-relaxed text-muted">{withRupees(a.explanation)}</p>
                    {short.length > 0 && a.proposed_emi && <Notice tone="caution" title={`Falls short in the ${short.map((x) => x.name).join(' and ')} scenario${short.length > 1 ? 's' : ''}`}>The proposal does not keep the buffer in every stress scenario.</Notice>}
                  </div>
                </Card>
                {a.maximum_affordable_emi != null && <CompareEmis id={id} a={a} />}
                <Recommendations id={id} />
                {a.notes.length > 0 && <Card title="Notes on the evidence"><ul className="list-disc space-y-2 pl-4 text-sm text-muted">{a.notes.map((n) => <li key={n}>{humanise(withRupees(n))}</li>)}</ul></Card>}
              </div>
            </div>
          )
        }}
      </Loaded>
    </>
  )
}
