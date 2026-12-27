import type { UseQueryResult } from '@tanstack/react-query'
import { AlertTriangle, CheckCircle2, CircleAlert, Info, Loader2, SearchX, WifiOff } from 'lucide-react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { toApiError } from '@/api/client'
import type { Tone } from '@/lib/status'

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

export function BrandLogo({ light = false, tagline = false }: { light?: boolean; tagline?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden>
        <rect width="32" height="32" rx="8" className={light ? 'fill-white' : 'fill-navy'} />
        <path d="M7 21c4 0 4-9 9-9s4 5 9 5" fill="none" strokeWidth="3" strokeLinecap="round" className={light ? 'stroke-navy' : 'stroke-white'} />
        <circle cx="25" cy="17" r="2.6" className="fill-amber" />
      </svg>
      <span className="leading-tight">
        <span className={cx('block text-lg font-semibold tracking-tight', light ? 'text-white' : 'text-navy')}>FlexiCredit</span>
        {tagline && <span className={cx('block text-xs', light ? 'text-white/80' : 'text-muted')}>Credit that adapts to how people earn.</span>}
      </span>
    </span>
  )
}

const TONES: Record<Tone, { box: string; icon: typeof Info }> = {
  good: { box: 'bg-mint text-teal', icon: CheckCircle2 },
  caution: { box: 'bg-amber-tint text-amber-ink', icon: AlertTriangle },
  risk: { box: 'bg-risk-tint text-risk-ink', icon: CircleAlert },
  neutral: { box: 'bg-canvas text-muted', icon: Info },
}

export function StatusBadge({ tone, children, wrap }: { tone: Tone; children: ReactNode; /** Lets long wording use two lines in a narrow column. */ wrap?: boolean }) {
  const { box, icon: Icon } = TONES[tone]
  return (
    <span className={cx('inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium', wrap ? 'rounded-xl text-left' : 'whitespace-nowrap rounded-full', box)}>
      <Icon className="size-3.5 shrink-0" aria-hidden />
      {children}
    </span>
  )
}

export function Notice({ tone, title, children }: { tone: Tone; title?: ReactNode; children?: ReactNode }) {
  const { box, icon: Icon } = TONES[tone]
  return (
    <div className={cx('flex gap-3 rounded-xl p-4 text-sm', box)}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0 space-y-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className="leading-relaxed text-ink">{children}</div>}
      </div>
    </div>
  )
}

export function Button({ variant = 'primary', busy, className, children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'quiet'; busy?: boolean }) {
  const look = {
    primary: 'bg-teal text-white hover:bg-[#125546]',
    secondary: 'border border-line bg-white text-navy hover:bg-canvas',
    quiet: 'text-teal hover:bg-mint',
  }[variant]
  return (
    <button type="button" {...props} disabled={props.disabled || busy} aria-busy={busy || undefined}
      className={cx('inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium transition-colors disabled:opacity-60', look, className)}>
      {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  )
}

export function Card({ title, subtitle, action, children, className }: { title?: ReactNode; subtitle?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx('card min-w-0 p-5', className)}>
      {(title || action) && <SectionHeader title={title} subtitle={subtitle} action={action} />}
      {children}
    </section>
  )
}

export function SectionHeader({ title, subtitle, action }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <header className="mb-4 flex items-start justify-between gap-4 [&>:last-child:not(:first-child)]:shrink-0">
      <div className="min-w-0">
        <h2 className="text-base font-semibold">{title}</h2>
        {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
      </div>
      {action}
    </header>
  )
}

export function PageHeader({ title, subtitle, action }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 max-w-2xl text-sm text-muted">{subtitle}</p>}
      </div>
      {action}
    </header>
  )
}

/** A labelled figure. `testId` lets tests compare the same figure across both interfaces. */
export function Metric({ label, value, note, tone, size = 'md', testId }: { label: ReactNode; value: ReactNode; note?: ReactNode; tone?: Tone; size?: 'md' | 'lg'; testId?: string }) {
  const colour = tone === 'risk' ? 'text-risk-ink' : tone === 'good' ? 'text-teal' : tone === 'caution' ? 'text-amber-ink' : 'text-navy'
  return (
    <div className="min-w-0">
      <p className="text-sm text-muted">{label}</p>
      <p data-testid={testId} className={cx('num mt-1 font-semibold tracking-tight', size === 'lg' ? 'text-3xl' : 'text-xl', colour)}>{value}</p>
      {note && <p className="mt-1 text-xs text-muted">{note}</p>}
    </div>
  )
}

export function LoadingState({ label = 'Loading' }: { label?: string }) {
  return (
    <div role="status" className="flex min-h-32 items-center justify-center gap-2 text-sm text-muted">
      <Loader2 className="size-4 animate-spin" aria-hidden /> {label}…
    </div>
  )
}

export function EmptyState({ title, children, action }: { title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex min-h-32 flex-col items-center justify-center gap-2 p-6 text-center">
      <SearchX className="size-6 text-slate" aria-hidden />
      <p className="font-medium text-navy">{title}</p>
      {children && <div className="max-w-md text-sm text-muted">{children}</div>}
      {action}
    </div>
  )
}

export function ErrorState({ error, onRetry, title = 'This could not be loaded', retryLabel = 'Try again' }: { error: unknown; onRetry?: () => void; title?: string; retryLabel?: string }) {
  const e = toApiError(error)
  const Icon = e.code === 'offline' ? WifiOff : CircleAlert
  return (
    <div role="alert" className="flex min-h-32 flex-col items-center justify-center gap-2 p-6 text-center">
      <Icon className="size-6 text-risk" aria-hidden />
      <p className="font-medium text-navy">{title}</p>
      <p className="max-w-md text-sm text-muted">{e.message}</p>
      {e.details.map((d, i) => d.message && <p key={i} className="text-sm text-muted">{d.message}</p>)}
      {onRetry && <Button variant="secondary" onClick={onRetry}>{retryLabel}</Button>}
    </div>
  )
}

/** Shows loading, error or data for one request, so no screen can forget a state. */
export function Loaded<D>({ query, children, label }: { query: UseQueryResult<D>; children: (data: D) => ReactNode; label?: string }) {
  if (query.isPending) return <LoadingState label={label} />
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />
  return <>{children(query.data)}</>
}
