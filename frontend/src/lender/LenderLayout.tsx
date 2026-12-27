import { Bell, LogOut, Menu, Search, UserRound, X } from 'lucide-react'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate, useParams } from 'react-router'
import { useAlerts, useWorker } from '@/api/hooks'
import { AlertList } from '@/components/AlertList'
import { BrandLogo, cx, Loaded } from '@/components/ui'
import { usePage } from '@/lib/page'
import { session } from '@/lib/session'
import { NAV } from './nav'

function NavigationItems({ applicantId, onNavigate }: { applicantId: string | null; onNavigate?: () => void }) {
  return (
    <ul className="space-y-1">
      {NAV.map(({ section, label, icon: Icon, perApplicant }) => (
        <li key={section}>
          <NavLink to={`/lender${section && `/${section}`}${perApplicant && applicantId ? `/${applicantId}` : ''}`} end={!section} onClick={onNavigate}
            className={({ isActive }) => cx('flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors', isActive ? 'bg-mint text-teal' : 'text-muted hover:bg-canvas hover:text-navy')}>
            <Icon className="size-[18px] shrink-0" aria-hidden />{label}
          </NavLink>
        </li>
      ))}
    </ul>
  )
}

function Notifications({ applicantId }: { applicantId: string | null }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const alerts = useAlerts(applicantId ?? undefined)
  const { pathname } = useLocation()
  useEffect(() => setOpen(false), [pathname])
  useEffect(() => {
    if (!open) return
    const away = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key !== 'Escape' : box.current?.contains(e.target as Node)) return
      setOpen(false)
      if (e instanceof KeyboardEvent) box.current?.querySelector('button')?.focus()
    }
    document.addEventListener('keydown', away)
    document.addEventListener('pointerdown', away)
    return () => {
      document.removeEventListener('keydown', away)
      document.removeEventListener('pointerdown', away)
    }
  }, [open])
  const count = applicantId ? (alerts.data?.alerts.length ?? 0) : 0
  const unknown = !!applicantId && alerts.isError // never look like "no alerts" when they could not be loaded
  return (
    <div className="relative" ref={box}>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`Alerts${unknown ? ', could not be loaded' : count ? `, ${count} current` : ''}`}
        className="relative grid size-10 place-items-center rounded-xl text-muted hover:bg-canvas hover:text-navy">
        <Bell className="size-5" aria-hidden />
        {unknown ? <span aria-hidden className="absolute right-1 top-1 grid size-4 place-items-center rounded-full bg-amber-tint text-[10px] font-semibold text-amber-ink">?</span> : count > 0 && <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-risk-ink px-1 text-[10px] font-semibold text-white">{count}</span>}
      </button>
      {open && (
        <div role="dialog" aria-label="Current alerts" className="absolute -right-24 top-12 z-30 max-h-[70vh] w-[min(22rem,90vw)] overflow-y-auto rounded-2xl border border-line bg-white p-4 shadow-xl sm:right-0">
          {applicantId ? (
            <Loaded query={alerts}>{(d) => <><p className="mb-3 text-sm font-semibold text-navy">Current alerts for the selected applicant</p><AlertList alerts={d.alerts} /><p className="mt-3 text-xs text-muted">{d.disclaimer}</p></>}</Loaded>
          ) : <p className="text-sm text-muted">Open an applicant to see their cash-flow alerts.</p>}
        </div>
      )}
    </div>
  )
}

function SelectedApplicant({ id }: { id: string }) {
  const worker = useWorker(id)
  if (!worker.data) return null
  return (
    <Link to={`/lender/applicants/${id}`} className="block rounded-xl bg-canvas px-3 py-2.5 text-sm hover:bg-mint">
      <span className="block text-xs text-muted">Selected applicant</span>
      <span className="font-medium text-navy">{worker.data.name}</span>
    </Link>
  )
}

export function LenderLayout() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [term, setTerm] = useState('')
  const main = useRef<HTMLElement>(null)
  const menu = useRef<HTMLDialogElement>(null)
  const section = pathname.split('/')[2] ?? ''
  usePage(NAV.find((n) => n.section === section)?.label ?? 'Page not found', section, main)
  useEffect(() => { if (id) session.setApplicantId(id) }, [id])
  const applicantId = id ?? session.applicantId()

  function search(e: FormEvent) {
    e.preventDefault()
    navigate(`/lender/applicants?q=${encodeURIComponent(term.trim())}`)
  }

  const sidebar = (close?: () => void) => (
    <div className="flex h-full flex-col gap-6 p-4">
      <div className="flex items-center justify-between px-2 pt-2">
        <Link to="/lender" onClick={close} aria-label="FlexiCredit overview"><BrandLogo /></Link>
        {close && <button type="button" onClick={close} aria-label="Close menu" className="grid size-10 place-items-center rounded-xl text-muted hover:bg-canvas"><X className="size-5" aria-hidden /></button>}
      </div>
      <nav aria-label="Lender dashboard" className="flex-1 overflow-y-auto"><NavigationItems applicantId={applicantId} onNavigate={close} /></nav>
      {applicantId && <div onClick={close}><SelectedApplicant id={applicantId} /></div>}
      <p className="px-3 text-xs leading-relaxed text-muted">Synthetic data. Decision support only: the lender makes every lending decision.</p>
    </div>
  )

  return (
    <div className="min-h-dvh lg:pl-68">
      <a href="#main" className="sr-only z-50 rounded-lg bg-navy px-4 py-2 text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4">Skip to content</a>
      <aside className="fixed inset-y-0 left-0 hidden w-68 border-r border-line bg-white lg:block">{sidebar()}</aside>
      {/* A native modal: the browser keeps focus inside, closes on Escape and returns focus to the menu button. */}
      <dialog ref={menu} aria-label="Menu" onClick={(e) => e.target === e.currentTarget && menu.current?.close()}
        className="m-0 h-dvh max-h-none w-72 max-w-[85vw] bg-white backdrop:bg-navy/40 lg:hidden">{sidebar(() => menu.current?.close())}</dialog>
      <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-white px-4 sm:px-6">
        <button type="button" className="grid size-10 place-items-center rounded-xl text-navy hover:bg-canvas lg:hidden" aria-label="Open menu" aria-haspopup="dialog" onClick={() => menu.current?.showModal()}><Menu className="size-5" aria-hidden /></button>
        <form role="search" onSubmit={search} className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-3 size-4 text-slate" aria-hidden />
          <input type="search" aria-label="Search applicants" placeholder="Search applicants" value={term} onChange={(e) => setTerm(e.target.value)} className="h-10 w-full rounded-xl bg-canvas pl-9 pr-3 text-sm placeholder:text-muted" />
        </form>
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <Notifications applicantId={applicantId} />
          <span className="hidden items-center gap-2 rounded-xl bg-canvas px-3 py-2 text-sm text-navy md:flex"><UserRound className="size-4 text-muted" aria-hidden />Demo lender</span>
          <Link to="/" aria-label="Switch view" title="Switch view" className="grid size-10 place-items-center rounded-xl text-muted hover:bg-canvas hover:text-navy"><LogOut className="size-5" aria-hidden /></Link>
        </div>
      </header>
      <main id="main" ref={main} tabIndex={-1} className="mx-auto outline-none max-w-[1360px] space-y-6 p-4 sm:p-6"><Outlet /></main>
    </div>
  )
}
