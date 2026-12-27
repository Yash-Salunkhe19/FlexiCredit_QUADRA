import { ArrowDownLeft, ArrowUpRight, Hourglass } from 'lucide-react'
import { useState } from 'react'
import { useIncome, useTransactions } from '@/api/hooks'
import type { CleanedTransaction, Income } from '@/api/types'
import { Donut, MonthlyColumns } from '@/components/charts'
import { Button, cx } from '@/components/ui'
import { formatDate, formatInr, formatMonth, isNegative, plot } from '@/lib/format'
import { useI18n } from '../i18n'
import { Explained, Loaded, Pair, Panel, Pills, Title, useMe, word } from '../parts'

const signed = (pct: string) => `${isNegative(pct) ? '−' : '+'}${pct.replace('-', '')}%`

function Overview({ income }: { income: Income }) {
  const { t, locale } = useI18n()
  const gaps = income.payout_gaps
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <div className="space-y-5">
        <Panel title={t.income.trend} subtitle={t.income.trendHint}>
          <MonthlyColumns height={240} label={t.income.trend} seriesName={t.terms.earnings} data={income.monthly.map((m) => ({ month: formatMonth(m.month, locale), amount: m.net_income }))}
            references={[{ label: t.terms.average, value: income.average_income }, { label: t.terms.careful, value: income.conservative_income }]} />
          <details className="mt-4">
            <summary className="min-h-11 py-2.5 text-sm font-medium text-teal">{t.income.asList}</summary>
            <ul className="divide-y divide-line" aria-label={t.income.trend}>
              {income.monthly.toReversed().map((m) => (
                <li key={m.month} className="flex items-center justify-between gap-3 py-2.5">
                  <span>{formatMonth(m.month, locale)}</span>
                  <span className="text-right"><span className="num block font-semibold text-navy">{formatInr(m.net_income)}</span>{m.change_pct != null && <span className="num text-sm text-muted">{signed(m.change_pct)} <span className="sr-only">{t.income.fromBefore}</span></span>}</span>
                </li>
              ))}
            </ul>
          </details>
        </Panel>
        <Explained title={t.income.meaning} codes={['average_income', 'conservative_income', 'income_variation', 'risk_dependency', 'risk_payout_gaps', 'risk_short_history']} />
      </div>
      <div className="space-y-5">
        <Panel title={t.income.numbers}>
          <dl className="divide-y divide-line">
            <Pair label={t.terms.average} value={formatInr(income.average_income)} testId="income-average" />
            <Pair label={t.terms.careful} value={formatInr(income.conservative_income)} tone="good" testId="income-careful" />
            <Pair label={t.income.lowest} value={formatInr(income.minimum_income)} testId="income-min" />
            <Pair label={t.income.highest} value={formatInr(income.maximum_income)} testId="income-max" />
            <Pair label={t.income.variation} value={income.volatility ? `${word(t.levels, income.volatility)}${income.variation_pct != null ? ` (${income.variation_pct}%)` : ''}` : '—'} testId="income-variation" />
            <Pair label={t.income.dependency} value={income.dependency_level ? word(t.levels, income.dependency_level) : '—'} testId="income-dependency" />
          </dl>
          <p className="mt-3 text-sm leading-relaxed text-muted">{income.conservative_income ? t.home.difference : t.home.needMonths}</p>
        </Panel>
        <Panel title={t.income.sources} subtitle={t.income.sourcesHint}>
          {income.sources.length ? (
            <Donut label={t.income.sources} slices={income.sources.map((s) => ({ name: s.source_name, value: plot(s.share_pct), display: `${s.share_pct}%` }))}
              centre={<><p className="num text-3xl font-semibold text-navy">{income.sources.length}</p><p className="text-sm text-muted">{t.income.sourceCount}</p></>} />
          ) : <p className="text-muted">{t.income.noSources}</p>}
        </Panel>
        <Panel title={t.income.gaps}>
          {gaps.length ? <ul className="space-y-3">{gaps.map((g, i) => <li key={i} className="flex gap-3"><Hourglass className="mt-0.5 size-5 shrink-0 text-amber-ink" aria-hidden /><span>{t.income.gap(g.source_name, String(g.gap_days), String(g.expected_days))} <span className="text-sm text-muted">{formatDate(g.last_payout, locale)}</span></span></li>)}</ul>
            : <p className="text-muted">{t.income.noGaps}</p>}
        </Panel>
      </div>
    </div>
  )
}

function Row({ txn }: { txn: CleanedTransaction }) {
  const { t, locale } = useI18n()
  const into = txn.direction === 'credit'
  const Icon = into ? ArrowDownLeft : ArrowUpRight
  const ignored = txn.reason !== 'counted'
  return (
    <li className="flex items-center gap-3 py-3">
      <span className={cx('grid size-11 shrink-0 place-items-center rounded-2xl', into ? 'bg-mint text-teal' : 'bg-canvas text-navy')}><Icon className="size-5" aria-hidden /></span>
      <span className="min-w-0 flex-1">
        <span className="block break-words font-medium leading-snug text-navy">{txn.description || word(t.records.kinds, txn.classification)}</span>
        <span className="block text-sm text-muted">{txn.txn_date ? formatDate(txn.txn_date, locale) : t.records.noDate} · {txn.category ? word(t.records.categories, txn.category) : t.records.noCategory}</span>
        {ignored && <span className="mt-1 inline-block rounded-full bg-amber-tint px-2 py-0.5 text-xs font-medium text-amber-ink">{t.records.notCounted}</span>}
      </span>
      <span className="shrink-0 text-right">
        <span className={cx('num block font-semibold', ignored ? 'text-muted' : into ? 'text-teal' : 'text-navy')}>{txn.amount == null ? '—' : `${into ? '+' : txn.direction ? '−' : ''}${formatInr(txn.amount)}`}</span>
        {txn.direction && <span className="text-xs text-muted">{into ? t.records.moneyIn : t.records.moneyOut}</span>}
      </span>
    </li>
  )
}

const PAGE = 15
const KINDS = ['', 'earned_income', 'work_cost', 'essential_expense', 'emi_payment'] as const

function Records() {
  const me = useMe()
  const { t } = useI18n()
  const [kind, setKind] = useState<(typeof KINDS)[number]>('')
  const [limit, setLimit] = useState(PAGE)
  const query = useTransactions(me.id, kind, 0, limit)
  return (
    <Panel>
      <Pills legend={t.income.filter} name="kind" value={kind} onChange={(k) => { setKind(k); setLimit(PAGE) }} options={KINDS.map((k) => ({ value: k, label: k ? word(t.records.kinds, k) : t.income.all }))} />
      <Loaded query={query}>
        {({ items, total }) => items.length ? (
          <>
            <ul aria-label={t.income.history} className="mt-3 divide-y divide-line">{items.map((x) => <Row key={x.id} txn={x} />)}</ul>
            <p role="status" className="mt-4 text-center text-sm text-muted">{t.income.counted(String(items.length), String(total))}</p>
            {items.length < total && <Button variant="secondary" busy={query.isFetching} className="mt-3 min-h-12 w-full rounded-2xl" onClick={() => setLimit((n) => Math.min(n + PAGE, 500))}>{t.income.more}</Button>}
          </>
        ) : <p className="py-10 text-center text-muted">{t.income.noRecords}</p>}
      </Loaded>
    </Panel>
  )
}

export function MyIncome() {
  const me = useMe()
  const { t } = useI18n()
  const [view, setView] = useState<'overview' | 'history'>('overview')
  const income = useIncome(me.id)
  return (
    <>
      <Title subtitle={income.data && t.income.subtitle(String(income.data.months_observed))}>{t.income.title}</Title>
      <Pills fill legend={t.income.views} name="view" value={view} onChange={setView} options={[{ value: 'overview', label: t.income.overview }, { value: 'history', label: t.income.history }]} />
      {view === 'history' ? <Records /> : <Loaded query={income}>{(i) => <Overview income={i} />}</Loaded>}
    </>
  )
}
