import type { Income } from '@/api/types'
import { ChartCard, Donut, MonthlyColumns } from '@/components/charts'
import { Card, EmptyState, StatusBadge } from '@/components/ui'
import { formatDate, formatInr, formatMonth, humanise, plot } from '@/lib/format'
import { LEVEL_TONE } from '@/lib/status'

export function EarningsTrend({ income, height }: { income: Income; height?: number }) {
  return (
    <ChartCard title="Monthly net earnings" subtitle="After work costs such as fuel, before household expenses" rows={income.monthly}
      columns={[{ header: 'Month', cell: (m) => formatMonth(m.month) }, { header: 'Net earnings', align: 'right', cell: (m) => formatInr(m.net_income) }, { header: 'Change', align: 'right', cell: (m) => formatInr(m.change, { sign: true }) }, { header: 'Change %', align: 'right', cell: (m) => (m.change_pct == null ? '—' : `${m.change_pct.replace('-', '−')}%`) }]}>
      {income.monthly.length ? (
        <MonthlyColumns height={height} label="Monthly net earnings" data={income.monthly.map((m) => ({ month: formatMonth(m.month), amount: m.net_income }))}
          references={[{ label: 'Average', value: income.average_income }, { label: 'Conservative (P25)', value: income.conservative_income }]} />
      ) : <EmptyState title="No earnings recorded" />}
    </ChartCard>
  )
}

export function SourceMix({ income }: { income: Income }) {
  return (
    <ChartCard title="Income sources" subtitle="Share of gross earnings" rows={income.sources}
      columns={[{ header: 'Source', cell: (s) => s.source_name }, { header: 'Type', cell: (s) => humanise(s.kind) }, { header: 'Earned', align: 'right', cell: (s) => formatInr(s.gross_income) }, { header: 'Share', align: 'right', cell: (s) => `${s.share_pct}%` }]}
      footer={income.sources[0] && income.dependency_level && (
        <span className="flex flex-wrap items-center gap-2"><StatusBadge tone={LEVEL_TONE[income.dependency_level]!}>{humanise(income.dependency_level)} dependency</StatusBadge>{income.sources[0].share_pct}% comes from {income.sources[0].source_name}.</span>
      )}>
      {income.sources.length ? <Donut label="Income by source" slices={income.sources.map((s) => ({ name: s.source_name, value: plot(s.gross_income), display: `${s.share_pct}%` }))} /> : <EmptyState title="No income sources" />}
    </ChartCard>
  )
}

export function Volatility({ income }: { income: Income }) {
  return (
    <Card title="Income volatility" subtitle="Spread of monthly earnings around the average"
      action={income.volatility && <StatusBadge tone={LEVEL_TONE[income.volatility]!}>{humanise(income.volatility)}</StatusBadge>}>
      <dl className="space-y-3 text-sm">
        {[['Variation', income.variation_pct == null ? '—' : `${income.variation_pct}%`], ['Lowest month', formatInr(income.minimum_income)], ['Highest month', formatInr(income.maximum_income)], ['Months with no earnings', String(income.zero_income_months.length)], ['Months with no records', String(income.missing_months.length)]].map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4"><dt className="text-muted">{k}</dt><dd className="num font-medium text-navy">{v}</dd></div>
        ))}
      </dl>
    </Card>
  )
}

export function PayoutGaps({ income }: { income: Income }) {
  return (
    <Card title="Payout gaps" subtitle="Waits more than 1.5 times the usual interval">
      {income.payout_gaps.length ? (
        <ul className="space-y-3 text-sm">
          {income.payout_gaps.map((g, i) => (
            <li key={i} className="flex justify-between gap-4 border-b border-line/60 pb-3 last:border-0 last:pb-0">
              <span><span className="font-medium text-navy">{g.source_name}</span><span className="block text-muted">{formatDate(g.last_payout)} to {g.next_payout ? formatDate(g.next_payout) : 'end of records'}</span></span>
              <span className="num whitespace-nowrap text-right font-medium text-navy">{g.gap_days} days<span className="block font-normal text-muted">usual: {g.expected_days}</span></span>
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-muted">No unusual gaps. Payouts arrived about as often as expected.</p>}
    </Card>
  )
}
