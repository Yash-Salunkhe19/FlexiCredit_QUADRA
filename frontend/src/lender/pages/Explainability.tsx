import { ChevronDown } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useParams } from 'react-router'
import { useAssessment, useAssessments, useExplanation } from '@/api/hooks'
import type { Assessment, Explanation, Language } from '@/api/types'
import { DataTable } from '@/components/charts'
import { FormulaBreakdown } from '@/components/FormulaBreakdown'
import { MessageList } from '@/components/Messages'
import { Card, EmptyState, Loaded, Metric, Notice, StatusBadge } from '@/components/ui'
import { formatDate, formatInr, humanise, withRupees } from '@/lib/format'
import { describe, OUTCOMES, SCENARIO } from '@/lib/status'
import { ApplicantHeader } from '../ApplicantHeader'
import { RunAssessment } from '../RunAssessment'

function Panel({ title, summary, open, children }: { title: string; summary: ReactNode; open?: boolean; children: ReactNode }) {
  return (
    <details open={open} className="group card">
      <summary className="flex min-h-14 list-none items-center justify-between gap-4 px-5 py-3 [&::-webkit-details-marker]:hidden">
        <span className="font-semibold text-navy">{title}</span>
        <span className="flex items-center gap-3 text-sm text-muted"><span className="num text-right">{summary}</span><ChevronDown className="size-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden /></span>
      </summary>
      <div className="border-t border-line p-5 text-sm leading-relaxed">{children}</div>
    </details>
  )
}

function ScenarioBadge({ status }: { status: string }) {
  const d = describe(SCENARIO, status)
  return <StatusBadge tone={d.tone}>{d.label}</StatusBadge>
}

function Report({ a, e }: { a: Assessment; e: Explanation }) {
  const { income, quality, affordability, stress } = a.result
  const o = describe(OUTCOMES, a.outcome)
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="min-w-0 space-y-4">
        <Notice tone={o.tone} title={o.label}>{e.summary}</Notice>
        <Panel title="Data used" summary={`${quality.counted_records} of ${quality.total_records} records`} open>
          <DataTable caption="Income sources used" rows={income.sources} columns={[{ header: 'Income source', cell: (s) => s.source_name }, { header: 'Earned', align: 'right', cell: (s) => formatInr(s.gross_income) }, { header: 'Share', align: 'right', cell: (s) => `${s.share_pct}%` }]} />
          <p className="mt-4 text-muted">Data quality is {quality.rating}: {quality.usable_pct}% of records had no problems.{Object.keys(quality.exclusions).length > 0 && ` Left out: ${Object.entries(quality.exclusions).map(([k, n]) => `${humanise(k).toLowerCase()} (${n})`).join(', ')}.`}</p>
          {income.notes.map((n) => <p key={n} className="mt-2 text-muted">{n}</p>)}
        </Panel>
        <Panel title="Income" summary={`Average ${formatInr(income.average_income)} · P25 ${formatInr(income.conservative_income)}`}>
          <p>{income.percentile ? withRupees(income.percentile.text) : 'There is not enough history for a conservative income estimate.'}</p>
          <p className="mt-2 text-muted">{income.months_observed} months observed. Variation: {income.variation_pct ?? '—'}%.</p>
        </Panel>
        <Panel title="Maximum affordable EMI" summary={formatInr(affordability.maximum_affordable_emi)} open>
          {affordability.formula_result != null ? <FormulaBreakdown a={affordability} labels={{ income: 'Conservative income', expenses: 'Essential expenses', emi: 'Existing EMI', buffer: 'Liquidity buffer', result: 'Result' }} /> : <p>{withRupees(affordability.explanation)}</p>}
        </Panel>
        <Panel title="Proposed EMI and headroom" summary={formatInr(affordability.repayment_headroom)}><p>{withRupees(affordability.explanation)}</p></Panel>
        <Panel title="Stress-test findings" summary={stress.scenarios.length ? `${stress.scenarios.filter((s) => s.shortfall_cause !== 'none').length} of ${stress.scenarios.length} fall short` : 'Not run'}>
          {stress.scenarios.length > 0 && <DataTable caption="Stress scenarios" rows={stress.scenarios} columns={[{ header: 'Scenario', cell: (s) => <>{humanise(s.name)}<span className="num block text-xs text-muted sm:hidden">Income {formatInr(s.monthly_income)}</span><span className="mt-1.5 block sm:hidden"><ScenarioBadge status={s.status} /></span></> }, { header: 'Income', align: 'right', wide: true, cell: (s) => formatInr(s.monthly_income) }, { header: 'Cash above buffer', align: 'right', cell: (s) => formatInr(s.cash_above_buffer, { sign: true }) }, { header: 'Result', wide: true, cell: (s) => <ScenarioBadge status={s.status} /> }]} />}
          <p className="mt-4 text-muted">{stress.explanation}</p>
        </Panel>
        <Panel title="Everything in plain language" summary={`${e.explanation.length} points`}><MessageList items={e.explanation} /></Panel>
      </div>
      <div className="min-w-0 space-y-6">
        <Card title="Risks">{e.risks.length ? <ul className="space-y-2.5 text-sm">{e.risks.map((r, i) => <li key={i} className="rounded-xl bg-amber-tint p-3 leading-relaxed">{r.text}</li>)}</ul> : <p className="text-sm text-muted">No specific risks were found.</p>}</Card>
        <Card title="Recommendations"><MessageList items={e.recommendations} /></Card>
        <Card title="About this report">
          <div className="space-y-4"><Metric label="Saved" value={formatDate(a.created_at)} /><p className="text-sm text-muted">Engine {a.engine_version}. This is a saved snapshot: later records do not change it. It supports a decision and does not make one.</p></div>
        </Card>
      </div>
    </div>
  )
}

export function Explainability() {
  const id = useParams().id!
  const history = useAssessments(id)
  const [chosen, setChosen] = useState<string>()
  const [language, setLanguage] = useState<Language>('en')
  const items = history.data?.items ?? []
  const current = items.some((i) => i.id === chosen) ? chosen : items[0]?.id
  const assessment = useAssessment(current)
  const explanation = useExplanation(current, language)
  return (
    <>
      <ApplicantHeader id={id} title="Explainability Report" action={<RunAssessment key={id} id={id} label="Run new assessment" />} />
      <Loaded query={history}>
        {() => !current ? <Card><EmptyState title="No assessment yet" action={<RunAssessment id={id} />}>Run an assessment to create the first report.</EmptyState></Card> : (
          <>
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2 text-muted">Report
                <select value={current} onChange={(e) => setChosen(e.target.value)} className="h-10 rounded-xl border border-line bg-white px-3 text-ink">
                  {items.map((i, n) => <option key={i.id} value={i.id}>{new Date(i.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}{n === 0 ? ' (latest)' : ''}</option>)}
                </select>
              </label>
              <label className="flex items-center gap-2 text-muted">Explanation language
                <select value={language} onChange={(e) => setLanguage(e.target.value as Language)} className="h-10 rounded-xl border border-line bg-white px-3 text-ink"><option value="en">English</option><option value="hi">हिन्दी</option><option value="mr">मराठी</option></select>
              </label>
            </div>
            <Loaded query={assessment}>{(a) => <Loaded query={explanation}>{(e) => <Report a={a} e={e} />}</Loaded>}</Loaded>
          </>
        )}
      </Loaded>
    </>
  )
}
