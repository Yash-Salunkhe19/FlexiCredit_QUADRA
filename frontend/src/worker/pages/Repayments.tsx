import { ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { toApiError } from '@/api/client'
import { useDeleteRepayment, useRepayment, useRepayments } from '@/api/hooks'
import type { ReportedDetail, ReportedStatus } from '@/api/types'
import { StoredReceipt } from '@/components/receipt'
import { Button, EmptyState, LoadingState, Notice, StatusBadge } from '@/components/ui'
import { formatDate, formatInr } from '@/lib/format'
import { REPAYMENT_TONE } from '@/lib/repayments'
import { type Strings } from '../i18n/en'
import { useI18n } from '../i18n'
import { Failed, Loaded, Pair, Panel, Title, word } from '../parts'

const action = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl px-4 font-medium'

/** What went wrong with a change, in the worker's language. */
export function problemText(t: Strings, error: unknown): string {
  const { code } = toApiError(error)
  const e = t.repay.errors
  return ({
    duplicate_reference: e.duplicate, evidence_too_large: e.size, invalid_evidence: e.evidence, limit_reached: e.limit,
    not_pending: e.reviewed, changed_meanwhile: e.changed, offline: e.offline, unprocessable: e.details, validation_error: e.details, not_found: t.common.notFound,
  } as Record<string, string>)[code] ?? t.common.serverError
}

/** A form label without its remark in brackets, such as “(optional)”. */
export const short = (label: string) => label.replace(/ \([^)]*\)$/, '')

export function Status({ status }: { status: ReportedStatus }) {
  const { t } = useI18n()
  return <StatusBadge tone={REPAYMENT_TONE[status]}>{t.repay.status[status]}</StatusBadge>
}

export function Repayments() {
  const { t, locale } = useI18n()
  const list = useRepayments({ limit: 100 })
  return (
    <>
      <Title subtitle={t.repay.subtitle} back="/worker">{t.repay.title}</Title>
      <Link to="/worker/repayments/new" className={`${action} w-full bg-teal text-white hover:bg-[#125546] sm:w-auto`}><Plus className="size-5" aria-hidden />{t.repay.add}</Link>
      <Panel title={t.repay.history}>
        <Loaded query={list}>
          {({ items }) => items.length === 0 ? <EmptyState title={t.repay.empty}>{t.repay.emptyText}</EmptyState> : (
            <ul className="divide-y divide-line">
              {items.map((r) => (
                <li key={r.id}>
                  <Link to={`/worker/repayments/${r.id}`} className="flex items-center gap-3 rounded-xl py-3 hover:bg-canvas">
                    <span className="min-w-0 flex-1 space-y-1">
                      <span className="flex flex-wrap items-baseline justify-between gap-x-3"><span className="num text-lg font-semibold text-navy">{formatInr(r.amount)}</span><span className="text-sm text-muted">{t.repay.method[r.method]}</span></span>
                      <span className="block text-sm text-muted">{t.repay.paidOn(formatDate(r.payment_date, locale))}</span>
                      <Status status={r.status} />
                    </span>
                    <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Loaded>
      </Panel>
      <Notice tone="neutral">{t.repay.note}</Notice>
    </>
  )
}

function Outcome({ r }: { r: ReportedDetail }) {
  const { t } = useI18n()
  if (r.status === 'pending_review') return <Notice tone="caution" title={t.repay.status.pending_review}>{t.repay.note}</Notice>
  return (
    <Notice tone={REPAYMENT_TONE[r.status]} title={t.repay.status[r.status]}>
      {r.verification_basis && <p>{t.repay.checkedWith(t.repay.basis[r.verification_basis])}</p>}
      {r.rejection_reason && <p>{t.repay.reason}: <span className="break-words">{r.rejection_reason}</span></p>}
      {r.reviewer_name && <p>{t.repay.reviewer(r.reviewer_name)}</p>}
    </Notice>
  )
}

function Change({ r }: { r: ReportedDetail }) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const [asking, setAsking] = useState(false)
  const remove = useDeleteRepayment()
  return (
    <div className="space-y-3">
      {asking ? (
        <div role="group" aria-label={t.repay.delete} className="rounded-2xl bg-risk-tint p-4">
          <p className="mb-3 font-medium text-navy">{t.repay.deleteAsk}</p>
          <div className="flex flex-wrap gap-3">
            <Button busy={remove.isPending} className="min-h-11 bg-risk-ink hover:bg-risk-ink" onClick={() => remove.mutate({ id: r.id, version: r.version }, { onSuccess: () => navigate('/worker/repayments', { replace: true }) })}>{t.repay.deleteYes}</Button>
            <Button autoFocus variant="secondary" className="min-h-11" disabled={remove.isPending} onClick={() => setAsking(false)}>{t.repay.deleteNo}</Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-3">
          <Link to={`/worker/repayments/${r.id}/edit`} className={`${action} border border-line bg-white text-navy hover:bg-mint`}><Pencil className="size-4" aria-hidden />{t.repay.edit}</Link>
          <button type="button" onClick={() => setAsking(true)} className={`${action} text-risk-ink hover:bg-risk-tint`}><Trash2 className="size-4" aria-hidden />{t.repay.delete}</button>
        </div>
      )}
      {remove.isError && <div role="alert"><Notice tone="risk">{problemText(t, remove.error)}</Notice></div>}
    </div>
  )
}

function Details({ r }: { r: ReportedDetail }) {
  const { t, locale } = useI18n()
  return (
    <>
      <Outcome r={r} />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="space-y-5">
          <Panel title={t.repay.details}>
            <dl className="divide-y divide-line">
              <Pair label={short(t.repay.amount)} value={formatInr(r.amount)} testId="repay-amount" />
              <Pair label={t.repay.date} value={formatDate(r.payment_date, locale)} />
              <Pair label={t.repay.how} value={t.repay.method[r.method]} />
              <Pair label={short(t.repay.reference)} value={<span className="break-all">{r.upi_reference ?? t.repay.none}</span>} />
              <Pair label={short(t.repay.recipient)} value={<span className="wrap-anywhere">{r.recipient_name ?? t.repay.none}</span>} />
              {r.extracted?.app && <Pair label={t.repay.app} value={r.extracted.app} />}
            </dl>
            {r.notes && <p className="mt-3 whitespace-pre-line wrap-anywhere rounded-2xl bg-canvas p-4">{r.notes}</p>}
          </Panel>
          {r.status === 'pending_review' && <Change r={r} />}
        </div>
        <div className="space-y-5">
          <Panel title={t.repay.preview}>
            {r.evidence ? <StoredReceipt id={r.id} version={r.version} alt={t.repay.preview} open={t.repay.openReceipt} loading={<LoadingState label={t.common.loading} />} failed={(e, retry) => <Failed error={e} onRetry={retry} />} /> : <p className="text-muted">{t.repay.noReceipt}</p>}
          </Panel>
          <Panel title={t.repay.past}>
            <ol className="space-y-3">
              {r.history.map((h, i) => <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-3"><span className="font-medium text-navy">{word(t.repay.action, h.action)}</span><time dateTime={h.created_at} className="text-sm text-muted">{formatDate(h.created_at, locale)}</time></li>)}
            </ol>
          </Panel>
        </div>
      </div>
    </>
  )
}

export function RepaymentDetails() {
  const { t } = useI18n()
  const repayment = useRepayment(useParams().id!)
  return (
    <>
      <Title back="/worker/repayments">{t.repay.details}</Title>
      <Loaded query={repayment}>{(r) => <Details r={r} />}</Loaded>
    </>
  )
}
