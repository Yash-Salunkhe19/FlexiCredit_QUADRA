import { CreditCard, Lightbulb, PiggyBank, ShoppingBasket, SlidersHorizontal, Wallet } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { useAffordability, useAlerts, useIncome, useProfile, useRecommendations } from '@/api/hooks'
import type { Affordability, FinancialProfile, Income } from '@/api/types'
import { MonthlyColumns } from '@/components/charts'
import { cx, StatusBadge } from '@/components/ui'
import { formatDate, formatInr, formatMonth, isNegative } from '@/lib/format'
import { AFFORDABILITY, describe } from '@/lib/status'
import { useI18n } from '../i18n'
import { AlertItem, Go, Loaded, Panel, Title, useMe, word } from '../parts'

function Tile({ icon: Icon, label, value, note, tint, testId }: { icon: typeof Wallet; label: string; value: string; note?: string; tint: string; testId: string }) {
  return (
    <div className={cx('min-w-0 rounded-3xl p-4', tint)}>
      <p className="flex items-center gap-2 text-sm font-medium text-ink"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-white/80 text-navy"><Icon className="size-4" aria-hidden /></span>{label}</p>
      <p data-testid={testId} className="num mt-3 text-xl font-semibold tracking-tight text-navy sm:text-2xl">{value}</p>
      {note && <p className="mt-0.5 text-sm text-muted">{note}</p>}
    </div>
  )
}

function Overview({ profile, income }: { profile: FinancialProfile; income?: Income }) {
  const { t, locale } = useI18n()
  const month = profile.monthly_summaries.at(-1)
  const change = income?.monthly.find((m) => m.month === month?.month)?.change_pct
  const balance = profile.latest_balance
  const asOf = balance ? t.home.asOf(formatDate(balance.as_of, locale)) : undefined
  return (
    <section aria-label={t.home.subtitle} className="space-y-3">
      <div className="rounded-3xl bg-navy p-6 text-white">
        {month ? (
          <>
            <p className="text-white/80">{t.home.earned(formatMonth(month.month, locale, 'long'))}</p>
            <p data-testid="home-earned" className="num mt-1 text-4xl font-semibold tracking-tight">{formatInr(month.net_income)}</p>
            <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-white/80">
              {change != null && <span className="num rounded-full bg-white/15 px-3 py-1 font-medium text-white">{t.home.versus(`${isNegative(change) ? '−' : '+'}${change.replace('-', '')}`)}</span>}
              {t.home.afterCosts}
            </p>
          </>
        ) : <p>{t.home.noMonths}</p>}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Tile icon={ShoppingBasket} tint="bg-amber-tint" label={t.home.expenses} value={formatInr(month?.essential_expenses)} testId="home-expenses"
          note={month && Number(month.discretionary_expenses) > 0 ? t.home.otherSpending(formatInr(month.discretionary_expenses)) : month && formatMonth(month.month, locale)} />
        <Tile icon={CreditCard} tint="bg-[#e9eef8]" label={t.home.emis} value={formatInr(profile.total_existing_emi)} note={t.home.everyMonth} testId="home-emis" />
        <Tile icon={PiggyBank} tint="bg-[#d9eae3]" label={t.home.savings} value={formatInr(balance?.savings)} note={asOf ?? t.home.notRecorded} testId="home-savings" />
        <Tile icon={Wallet} tint="bg-white" label={t.home.balance} value={formatInr(balance?.available_balance)} note={asOf ?? t.home.notRecorded} testId="home-balance" />
      </div>
    </section>
  )
}

function WhatIf() {
  const { t } = useI18n()
  return (
    <section className="rounded-3xl bg-teal p-6 text-white">
      <div className="flex items-start gap-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/15"><SlidersHorizontal className="size-6" aria-hidden /></span>
        <div><h2 className="text-xl font-semibold text-white">{t.home.whatIfTitle}</h2><p className="mt-1 text-white/90">{t.home.whatIfText}</p></div>
      </div>
      <div className="mt-5 grid grid-cols-3 gap-2">
        {['10', '20', '30'].map((pct) => <Link key={pct} to={`/worker/simulator?less=${pct}`} className="grid min-h-12 place-items-center rounded-2xl bg-white px-2 py-2 text-center text-sm font-semibold leading-tight text-teal hover:bg-mint focus-visible:outline-white">{t.home.less(pct)}</Link>)}
      </div>
    </section>
  )
}

export function Pair({ label, value, testId, tone }: { label: ReactNode; value: ReactNode; testId?: string; tone?: 'risk' | 'good' }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5">
      <dt className="text-muted">{label}</dt>
      <dd data-testid={testId} className={cx('num whitespace-nowrap text-lg font-semibold', tone === 'risk' ? 'text-risk-ink' : tone === 'good' ? 'text-teal' : 'text-navy')}>{value}</dd>
    </div>
  )
}

function IncomeSummary({ income }: { income: Income }) {
  const { t, locale } = useI18n()
  return (
    <>
      <MonthlyColumns height={190} label={t.home.incomeTitle} seriesName={t.terms.earnings} data={income.monthly.slice(-6).map((m) => ({ month: formatMonth(m.month, locale), amount: m.net_income }))} />
      <dl className="mt-3 divide-y divide-line">
        <Pair label={t.terms.average} value={formatInr(income.average_income)} testId="home-average" />
        <Pair label={t.terms.careful} value={formatInr(income.conservative_income)} testId="home-careful" tone="good" />
      </dl>
      <p className="mt-3 text-sm leading-relaxed text-muted">{income.conservative_income ? t.home.difference : t.home.needMonths}</p>
    </>
  )
}

function Readiness({ a }: { a: Affordability }) {
  const { t } = useI18n()
  const short = isNegative(a.repayment_headroom)
  return (
    <>
      <p className="text-muted">{t.terms.maximum}</p>
      <p data-testid="home-max-emi" className="num mt-1 text-4xl font-semibold tracking-tight text-teal">{formatInr(a.maximum_affordable_emi)}</p>
      {a.proposed_emi && (
        <dl className="mt-3 divide-y divide-line">
          <Pair label={t.terms.planned} value={formatInr(a.proposed_emi)} testId="home-planned" />
          {a.repayment_headroom && <Pair label={short ? t.terms.short : t.terms.left} value={formatInr(a.repayment_headroom.replace('-', ''))} tone={short ? 'risk' : 'good'} testId="home-left" />}
        </dl>
      )}
      <div className="mt-3"><StatusBadge tone={describe(AFFORDABILITY, a.status).tone}>{word(t.codes.affordability, a.status)}</StatusBadge></div>
      <p className="mb-4 mt-3 text-sm text-muted">{t.home.estimateOnly}</p>
      <Go to="/worker/readiness">{t.home.readinessOpen}</Go>
    </>
  )
}

export function Home() {
  const me = useMe()
  const { t, language } = useI18n()
  const profile = useProfile(me.id)
  const income = useIncome(me.id)
  const affordability = useAffordability(me.id)
  const alerts = useAlerts(me.id, language)
  const recommendations = useRecommendations(me.id, language)
  const hour = new Date().getHours()
  const tip = recommendations.data?.recommendations[0]
  return (
    <>
      <Title subtitle={t.home.subtitle}>{(hour < 12 ? t.home.morning : hour < 17 ? t.home.afternoon : t.home.evening)(me.name)}</Title>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="space-y-5">
          <Loaded query={profile}>{(p) => <Overview profile={p} income={income.data} />}</Loaded>
          <WhatIf />
          <Panel title={t.home.insightsTitle} action={<Go quiet to="/worker/insights">{t.home.insightsOpen}</Go>}>
            <Loaded query={alerts}>{(a) => (a.alerts.length ? <ul className="space-y-4">{a.alerts.slice(0, 2).map((x, i) => <AlertItem key={i} alert={x} />)}</ul> : <p className="text-muted">{t.home.noAlerts}</p>)}</Loaded>
            {tip && <p className="mt-4 flex gap-3 rounded-2xl bg-mint p-4"><Lightbulb className="mt-0.5 size-5 shrink-0 text-teal" aria-hidden /><span><span className="block text-sm font-semibold text-teal">{t.home.suggestion}</span>{tip.text}</span></p>}
          </Panel>
        </div>
        <div className="space-y-5">
          <Panel title={t.home.readinessTitle}><Loaded query={affordability}>{(a) => <Readiness a={a} />}</Loaded></Panel>
          <Panel title={t.home.incomeTitle} action={<Go quiet to="/worker/income">{t.home.incomeOpen}</Go>}><Loaded query={income}>{(i) => <IncomeSummary income={i} />}</Loaded></Panel>
        </div>
      </div>
    </>
  )
}
