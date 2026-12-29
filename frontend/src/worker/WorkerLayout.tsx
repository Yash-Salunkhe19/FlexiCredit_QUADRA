import { Bell, ChartNoAxesColumn, House, Lightbulb, SlidersHorizontal, UserRound } from 'lucide-react'
import { useRef } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { useAlerts } from '@/api/hooks'
import type { Language } from '@/api/types'
import { BrandLogo, cx } from '@/components/ui'
import { usePage } from '@/lib/page'
import { LANGUAGES, useI18n } from './i18n'
import { useMe } from './parts'

const NAV = [
  { to: '/worker', key: 'home', icon: House, also: ['/worker/readiness', '/worker/planner', '/worker/repayments'] },
  { to: '/worker/income', key: 'income', icon: ChartNoAxesColumn },
  { to: '/worker/simulator', key: 'simulator', icon: SlidersHorizontal },
  { to: '/worker/insights', key: 'insights', icon: Lightbulb },
  { to: '/worker/profile', key: 'profile', icon: UserRound },
] as const

function Header() {
  const me = useMe()
  const { t, language, setLanguage } = useI18n()
  const alerts = useAlerts(me.id, language)
  const count = alerts.data?.alerts.length ?? 0
  const round = 'relative grid size-11 shrink-0 place-items-center rounded-full bg-white text-navy shadow-[0_1px_3px_rgb(16_43_70/0.06)] hover:bg-mint'
  return (
    <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 pt-4 sm:px-6">
      <Link to="/worker" aria-label="FlexiCredit" className="rounded-lg"><BrandLogo /></Link>
      <div className="flex items-center gap-2">
        <select aria-label={t.common.language} value={language} onChange={(e) => setLanguage(e.target.value as Language)}
          className="h-11 rounded-full bg-white px-3 text-sm font-medium text-navy shadow-[0_1px_3px_rgb(16_43_70/0.06)]">
          {LANGUAGES.map((l) => <option key={l.code} value={l.code} lang={l.code}>{l.short}</option>)}
        </select>
        <Link to="/worker/insights" aria-label={alerts.isError ? t.header.alertsUnknown : t.header.alerts(count)} className={round}>
          <Bell className="size-5" aria-hidden />
          {alerts.isError ? <span className="absolute right-0 top-0 grid size-5 place-items-center rounded-full bg-amber-tint text-xs font-semibold text-amber-ink" aria-hidden>?</span> : count > 0 && <span className="absolute right-0 top-0 grid h-5 min-w-5 place-items-center rounded-full bg-risk-ink px-1 text-xs font-semibold text-white" aria-hidden>{count}</span>}
        </Link>
      </div>
    </header>
  )
}

export function WorkerLayout() {
  const { t } = useI18n()
  const { pathname } = useLocation()
  const main = useRef<HTMLElement>(null)
  const titles: Record<string, string> = { '': t.nav.home, income: t.income.title, readiness: t.readiness.title, planner: t.plan.title, simulator: t.sim.title, insights: t.insights.title, profile: t.profile.title, repayments: t.repay.title }
  const section = pathname.split('/')[2] ?? ''
  usePage(titles[section] ?? t.common.pageNotFound, section, main)
  return (
    <div className="min-h-dvh pb-28">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-xl focus:bg-white focus:px-4 focus:py-2">{t.common.skip}</a>
      <Header />
      <main id="main" ref={main} tabIndex={-1} className="mx-auto outline-none w-full max-w-5xl space-y-5 px-4 pt-5 sm:px-6"><Outlet /></main>
      <nav aria-label={t.common.menu} className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] md:inset-x-auto md:bottom-5 md:left-1/2 md:w-[34rem] md:-translate-x-1/2 md:rounded-3xl md:border md:pb-0 md:shadow-lg">
        <ul className="grid grid-cols-5 px-1 md:px-3">
          {NAV.map((n) => {
            const here = pathname === n.to || (n.to !== '/worker' && pathname.startsWith(`${n.to}/`)) || ('also' in n && n.also.some((p) => pathname === p || pathname.startsWith(`${p}/`)))
            return (
              <li key={n.key}>
                <NavLink to={n.to} end aria-current={here ? 'page' : undefined} className={cx('flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-medium', here ? 'text-teal' : 'text-muted hover:text-navy')}>
                  <span className={cx('grid h-8 w-14 place-items-center rounded-full transition-colors', here && 'bg-mint')}><n.icon className="size-5" strokeWidth={here ? 2.4 : 2} aria-hidden /></span>
                  {t.nav[n.key]}
                </NavLink>
              </li>
            )
          })}
        </ul>
      </nav>
    </div>
  )
}
