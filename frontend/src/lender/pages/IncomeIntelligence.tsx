import { useParams } from 'react-router'
import { useIncome } from '@/api/hooks'
import type { Income } from '@/api/types'
import { AmountBars } from '@/components/charts'
import { Card, cx, Loaded, Metric, Notice } from '@/components/ui'
import { formatInr, withRupees } from '@/lib/format'
import { ApplicantHeader } from '../ApplicantHeader'
import { EarningsTrend, PayoutGaps, SourceMix, Volatility } from '../IncomePanels'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** The sorted months, with the ones the percentile falls between marked. */
function PercentileStrip({ income }: { income: Income }) {
  const p = income.percentile
  if (!p) return null
  const low = Math.floor(Number(p.position))
  return (
    <>
      <ol className="flex flex-wrap gap-1.5" aria-label="Monthly earnings from lowest to highest">
        {p.sorted_values.map((v, i) => (
          <li key={i} className={cx('num rounded-lg px-2.5 py-1.5 text-xs', i === low || (i === low + 1 && Number(p.position) % 1 !== 0) ? 'bg-amber-tint font-semibold text-amber-ink' : i < low ? 'bg-canvas text-muted' : 'bg-mint text-teal')}>{formatInr(v)}</li>
        ))}
      </ol>
      <p className="mt-3 text-sm leading-relaxed text-muted">{withRupees(p.text)}</p>
    </>
  )
}

function Seasonality({ income }: { income: Income }) {
  const text = {
    insufficient_history: 'At least 24 months covering every calendar month twice are needed before a seasonal pattern can be shown.',
    no_pattern: 'No calendar month was consistently higher or lower than average.',
  }[income.seasonality_status]
  return (
    <Card title="Seasonal pattern" subtitle="Months that were high or low in every year observed. 1.00 is an average month.">
      {text ? <p className="text-sm text-muted">{text}</p> : (
        <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6 xl:grid-cols-12">
          {income.seasonality.map((s) => (
            <li key={s.calendar_month} className={cx('rounded-xl px-2 py-2.5 text-center text-sm', s.pattern === 'higher' ? 'bg-mint text-teal' : s.pattern === 'lower' ? 'bg-amber-tint text-amber-ink' : 'bg-canvas text-muted')}>
              <span className="block">{MONTHS[s.calendar_month - 1]}</span><span className="num block font-semibold">{s.index}</span><span className="block text-xs">{s.pattern}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

export function IncomeIntelligence() {
  const id = useParams().id!
  const income = useIncome(id)
  return (
    <>
      <ApplicantHeader id={id} title="Income Intelligence" />
      <Loaded query={income}>
        {(i) => (
          <>
            {i.notes.map((n) => <Notice key={n} tone="neutral">{n}</Notice>)}
            <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
              <EarningsTrend income={i} height={300} />
              <SourceMix income={i} />
            </div>
            <div className="grid gap-6 xl:grid-cols-2">
              <Card title="Average and conservative income" subtitle="The assessment uses the conservative figure">
                <AmountBars rows={[{ label: 'Average monthly income', amount: i.average_income, tone: 'muted', testId: 'average' }, { label: 'Conservative income (P25)', amount: i.conservative_income, testId: 'p25' }]} />
                <p className="mt-4 text-sm leading-relaxed text-muted">The average is pulled up by strong months. P25 is the level that about three in four past months reached or passed, so a repayment planned on it leans on fewer good months. It describes the past and does not promise future income.</p>
              </Card>
              <Card title="How P25 was calculated" subtitle={`${i.months_observed} months, lowest to highest`}>
                {i.percentile ? <PercentileStrip income={i} /> : <p className="text-sm text-muted">Not calculated: there are too few months of history.</p>}
              </Card>
            </div>
            <div className="grid gap-6 md:grid-cols-2">
              <Volatility income={i} />
              <PayoutGaps income={i} />
            </div>
            <Card title="Totals"><div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
              <Metric label="Months observed" value={i.months_observed} /><Metric label="Total net earnings" value={formatInr(i.total_net_income)} />
              <Metric label="Lowest month" value={formatInr(i.minimum_income)} /><Metric label="Highest month" value={formatInr(i.maximum_income)} />
            </div></Card>
            <Seasonality income={i} />
          </>
        )}
      </Loaded>
    </>
  )
}
