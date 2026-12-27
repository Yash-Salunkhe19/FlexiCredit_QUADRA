import type { Affordability, Scenario } from '@/api/types'
import { formatInr, humanise, isNegative, withRupees } from '@/lib/format'
import { describe, SCENARIO } from '@/lib/status'
import { Card, cx, StatusBadge } from './ui'

/** One stress scenario with every amount behind it, all as returned by the backend. */
export function ScenarioCard({ s, a, proposedEmi, standard }: { s: Scenario; a: Affordability; proposedEmi: string; standard?: Scenario }) {
  const status = describe(SCENARIO, s.status)
  const rows = [
    ['Monthly income', s.monthly_income], ['Essential expenses', a.essential_expenses], ['Existing EMI', a.existing_emi],
    ['Proposed EMI', proposedEmi], ['Liquidity buffer', a.liquidity_buffer],
  ] as const
  return (
    <Card title={`${humanise(s.name)} month`} action={<StatusBadge tone={status.tone}>{status.label}</StatusBadge>}>
      <p className="text-sm text-muted">Cash above the buffer</p>
      <p data-testid={`position-${s.name}`} className={cx('num mt-1 text-3xl font-semibold tracking-tight', isNegative(s.cash_above_buffer) ? 'text-risk-ink' : 'text-teal')}>{formatInr(s.cash_above_buffer, { sign: true })}</p>
      {standard && standard.cash_above_buffer !== s.cash_above_buffer && <p className="mt-1 text-sm text-muted">Standard scenario: <span className="num">{formatInr(standard.cash_above_buffer, { sign: true })}</span></p>}
      <dl className="mt-4 space-y-2 border-t border-line pt-4 text-sm">
        {rows.map(([label, value], i) => <div key={label} className="flex justify-between gap-3"><dt className="text-muted">{label}</dt><dd className="num font-medium text-navy">{i ? '− ' : ''}{formatInr(value)}</dd></div>)}
        <div className="flex justify-between gap-3 border-t border-line pt-2"><dt className="text-muted">Largest EMI that keeps the buffer</dt><dd className="num font-semibold text-navy">{formatInr(s.maximum_emi_in_scenario)}</dd></div>
      </dl>
      <p className="mt-4 text-sm leading-relaxed text-muted">{withRupees(s.explanation)}</p>
    </Card>
  )
}
