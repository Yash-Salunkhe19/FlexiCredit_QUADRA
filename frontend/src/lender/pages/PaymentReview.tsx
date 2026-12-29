import { ArrowLeft } from 'lucide-react'
import { type FormEvent, type ReactNode, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { toApiError } from '@/api/client'
import { useRepayment, useRepayments, useReview, useWorkers } from '@/api/hooks'
import type { Extracted, Reported, ReportedDetail, ReportedStatus, VerifyRequest } from '@/api/types'
import { Choices, TextField } from '@/components/fields'
import { StoredReceipt } from '@/components/receipt'
import { Button, Card, EmptyState, ErrorState, Loaded, LoadingState, Notice, PageHeader, StatusBadge } from '@/components/ui'
import { formatDate, formatInr, humanise } from '@/lib/format'
import { cleanAmount, cleanReference, REPAYMENT_TONE } from '@/lib/repayments'
import { noErrors } from '@/lib/validate'

const PAGE = 20
const STATUS: Record<ReportedStatus, string> = { pending_review: 'Unverified', verified: 'Verified', rejected: 'Rejected' }
const METHOD: Record<Reported['method'], string> = { upi: 'UPI', bank_transfer: 'Bank transfer', cash: 'Cash' }
const BASIS: Record<VerifyRequest['basis'], { label: string; hint: string }> = {
  lender_account_statement: { label: 'Our own account statement', hint: 'The money is visible in the account it was paid into.' },
  payment_provider_confirmation: { label: 'Payment provider', hint: 'The bank or UPI service confirmed the reference.' },
  recipient_confirmation: { label: 'Person or company paid', hint: 'They confirmed that they received the money.' },
}
const SAME: Record<NonNullable<Reported['possible_duplicates']>[number]['reasons'][number], string> = { same_reference: 'same reference', same_image: 'same image', same_amount_and_date: 'same amount and date' }
const select = 'h-11 rounded-xl border border-line bg-white px-3 text-sm'
const when = (iso: string) => new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))

export const Status = ({ status }: { status: ReportedStatus }) => <StatusBadge tone={REPAYMENT_TONE[status]}>{STATUS[status]}</StatusBadge>

export function PaymentReview() {
  const [params, setParams] = useSearchParams()
  const worker = params.get('worker') ?? ''
  const asked = params.get('status') ?? ''
  const status = asked in STATUS ? (asked as ReportedStatus) : undefined
  const offset = Math.max(0, Math.floor(Number(params.get('from')) || 0))
  const workers = useWorkers()
  const list = useRepayments({ worker_id: worker || undefined, status, limit: PAGE, offset })
  const update = (key: string, value: string) => setParams((p) => { value ? p.set(key, value) : p.delete(key); if (key !== 'from') p.delete('from'); return p }, { replace: true })
  return (
    <>
      <PageHeader title="Payment Review" subtitle="Repayments that workers report themselves. They are kept apart from the synthetic bank transactions and never change income, EMIs or affordability." />
      <section className="card overflow-hidden">
        <div className="flex flex-wrap gap-3 border-b border-line p-4">
          <select aria-label="Worker" value={worker} onChange={(e) => update('worker', e.target.value)} className={select}>
            <option value="">All workers</option>{workers.data?.items.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
          <select aria-label="Review status" value={status ?? ''} onChange={(e) => update('status', e.target.value)} className={select}>
            <option value="">All statuses</option>{Object.entries(STATUS).map(([k, label]) => <option key={k} value={k}>{label}{list.data && ` (${list.data.counts[k as ReportedStatus] ?? 0})`}</option>)}
          </select>
        </div>
        <Loaded query={list}>
          {({ items, total }) => items.length === 0 ? (
            <EmptyState title={worker || status || offset ? 'No repayments match' : 'No repayments reported yet'} action={(worker || status || offset) ? <Button variant="secondary" onClick={() => setParams({}, { replace: true })}>Clear filters</Button> : undefined}>
              {worker || status || offset ? 'Try another worker or status.' : 'When a worker adds a repayment in the Gig Worker app, it appears here.'}
            </EmptyState>
          ) : (
            <>
              <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label="Reported repayments">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-line text-left text-muted">
                      <th scope="col" className="px-4 py-3 font-medium">Worker</th><th scope="col" className="px-4 py-3 text-right font-medium">Amount</th>
                      <th scope="col" className="hidden px-4 py-3 font-medium sm:table-cell">Paid on</th><th scope="col" className="hidden px-4 py-3 font-medium md:table-cell">Method</th>
                      <th scope="col" className="hidden px-4 py-3 font-medium xl:table-cell">Reference</th><th scope="col" className="hidden px-4 py-3 font-medium sm:table-cell">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((r) => (
                      <tr key={r.id} className="border-b border-line/60 last:border-0 hover:bg-canvas/60">
                        <td className="px-4 py-3">
                          <Link to={`/lender/payments/${r.id}`} aria-label={`Review ${formatInr(r.amount)} from ${r.worker_name}`} className="inline-flex min-h-6 items-center font-medium text-navy hover:underline">{r.worker_name}</Link>
                          <span className="block text-xs text-muted">Reported {formatDate(r.submitted_at)}</span>
                          {!!r.possible_duplicates?.length && <span className="block text-xs font-medium text-amber-ink">Possible duplicate</span>}
                          <span className="mt-1.5 block sm:hidden"><Status status={r.status} /></span>
                        </td>
                        <td className="num px-4 py-3 text-right font-medium">{formatInr(r.amount)}</td>
                        <td className="num hidden whitespace-nowrap px-4 py-3 sm:table-cell">{formatDate(r.payment_date)}</td>
                        <td className="hidden px-4 py-3 md:table-cell">{METHOD[r.method]}</td>
                        <td className="num hidden px-4 py-3 xl:table-cell">{r.upi_reference ?? '—'}</td>
                        <td className="hidden px-4 py-3 sm:table-cell"><Status status={r.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-sm text-muted">
                <p role="status">{offset + 1} to {offset + items.length} of {total}</p>
                {total > PAGE && <div className="flex gap-2"><Button variant="secondary" disabled={!offset} onClick={() => update('from', String(Math.max(0, offset - PAGE)))}>Newer</Button><Button variant="secondary" disabled={offset + PAGE >= total} onClick={() => update('from', String(offset + PAGE))}>Older</Button></div>}
              </div>
            </>
          )}
        </Loaded>
      </section>
    </>
  )
}

/** Whether a value was read from the image or typed. This describes how it was entered, not whether it is true. */
function origin(r: ReportedDetail, key: keyof Extracted, value: string | null): string | undefined {
  if (value == null) return
  const read = r.extracted?.[key]
  if (!read) return 'Typed by the worker'
  const plain = (v: string) => (key === 'amount' ? String(Number(cleanAmount(v))) : key === 'upi_reference' ? cleanReference(v) : v.trim())
  return plain(read) === plain(value) ? 'Read from the image, confirmed by the worker' : `Changed by the worker. The image was read as “${read}”`
}

function Row({ label, value, note, testId }: { label: string; value: ReactNode; note?: string; testId?: string }) {
  return (
    <div className="grid gap-x-4 py-2.5 sm:grid-cols-[9rem_1fr]">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="min-w-0 wrap-anywhere"><span data-testid={testId} className="num font-medium text-navy">{value}</span>{note && <span className="block text-xs text-muted">{note}</span>}</dd>
    </div>
  )
}

const OUTDATED = ['changed_meanwhile', 'not_pending', 'not_found']

function Decide({ r, onReload }: { r: ReportedDetail; onReload: () => void }) {
  const review = useReview(r.id)
  const [action, setAction] = useState<'verify' | 'reject'>('verify')
  const [name, setName] = useState('')
  const [basis, setBasis] = useState<VerifyRequest['basis'] | ''>('')
  const [proof, setProof] = useState('')
  const [checked, setChecked] = useState(false)
  const [reason, setReason] = useState('')
  const [tried, setTried] = useState(false)
  const verify = action === 'verify'
  const errors = {
    name: name.trim().length < 2 ? 'Enter the reviewer’s name.' : undefined,
    basis: verify && !basis ? 'Choose what you checked the payment against.' : undefined,
    proof: verify && proof.trim().length < 3 ? 'Enter where it can be found again, such as a statement line.' : undefined,
    checked: verify && !checked ? 'Confirm that you checked this yourself.' : undefined,
    reason: !verify && reason.trim().length < 5 ? 'Enter a reason of at least 5 characters. The worker will see it.' : undefined,
  }
  const show = (key: keyof typeof errors) => (tried ? errors[key] : undefined)
  function submit(e: FormEvent) {
    e.preventDefault()
    setTried(true)
    if (!noErrors(errors)) return
    const who = { version: r.version, reviewer_name: name.trim() }
    review.mutate(verify ? { action: 'verify', body: { ...who, basis: basis as VerifyRequest['basis'], basis_reference: proof.trim(), independently_checked: true } } : { action: 'reject', body: { ...who, reason: reason.trim() } })
  }
  const problem = review.isError ? toApiError(review.error) : null
  return (
    <Card title="Review" subtitle="A decision is final and is kept in the history.">
      <form noValidate onSubmit={submit} className="space-y-4">
        <Choices legend="Decision" name="decision" value={action} onChange={(a) => { setAction(a); setTried(false); review.reset() }} options={[
          { value: 'verify', label: 'Verify', hint: 'You found this payment in a source that does not come from the worker.' },
          { value: 'reject', label: 'Reject', hint: 'It is wrong, a duplicate or cannot be confirmed.' },
        ]} />
        {verify ? (
          <>
            <Notice tone="caution">A screenshot can be edited, so it is not enough to verify a payment. Check it against one of these sources.</Notice>
            <div>
              <Choices legend="Checked against" name="basis" value={basis} onChange={setBasis} options={(Object.keys(BASIS) as VerifyRequest['basis'][]).map((value) => ({ value, ...BASIS[value] }))} />
              {show('basis') && <p role="alert" className="mt-1 text-sm text-risk-ink">{show('basis')}</p>}
            </div>
            <TextField label="Where you found it" value={proof} onChange={setProof} error={show('proof')} hint="For example: statement of 21 December, line 4." maxLength={120} />
          </>
        ) : <TextField label="Reason" rows={3} value={reason} onChange={setReason} error={show('reason')} hint="The worker will see this." maxLength={500} />}
        <TextField label="Reviewer’s name" value={name} onChange={setName} error={show('name')} hint="Written into the history as typed. This demo has no sign-in, so it cannot prove who the reviewer is." maxLength={120} />
        {verify && (
          <div>
            <label className="flex cursor-pointer items-start gap-3 text-sm text-ink"><input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-teal" />I checked the amount, date and reference in that source, not only on the receipt.</label>
            {show('checked') && <p role="alert" className="mt-1 text-sm text-risk-ink">{show('checked')}</p>}
          </div>
        )}
        {problem && (
          <div role="alert"><Notice tone="risk" title="The decision was not saved">
            <p>{problem.message}</p>
            {(OUTDATED.includes(problem.code) || problem.code === 'offline') && <button type="button" onClick={onReload} className="min-h-6 font-medium text-teal underline">Show the latest details</button>}
          </Notice></div>
        )}
        <Button type="submit" busy={review.isPending}>{verify ? 'Verify this repayment' : 'Reject this repayment'}</Button>
      </form>
    </Card>
  )
}

function Outcome({ r }: { r: ReportedDetail }) {
  if (r.status === 'pending_review') return <Notice tone="caution" title="Unverified">The worker reported this. It has not been checked and does not count as a confirmed payment.</Notice>
  return (
    <Notice tone={REPAYMENT_TONE[r.status]} title={STATUS[r.status]}>
      {r.verification_basis && <p>Checked against: {BASIS[r.verification_basis].label.toLowerCase()}. Found at: {r.verification_reference}</p>}
      {r.rejection_reason && <p>Reason: {r.rejection_reason}</p>}
      <p>Reviewer: {r.reviewer_name}{r.reviewed_at && `, ${when(r.reviewed_at)}`}. The name was typed in and is not proof of identity.</p>
    </Notice>
  )
}

function Review({ r, onReload }: { r: ReportedDetail; onReload: () => void }) {
  return (
    <>
      <Outcome r={r} />
      {!!r.possible_duplicates?.length && (
        <Notice tone="caution" title="This may be a duplicate">
          <ul className="space-y-1">{r.possible_duplicates.map((d) => <li key={d.repayment_id}><Link to={`/lender/payments/${d.repayment_id}`} className="font-medium text-teal underline">Repayment reported by {d.worker_id}</Link>: {d.reasons.map((x) => SAME[x]).join(', ')} ({STATUS[d.status].toLowerCase()})</li>)}</ul>
        </Notice>
      )}
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <div className="space-y-6">
          <Card title="Reported details">
            <dl className="divide-y divide-line">
              <Row label="Amount" value={formatInr(r.amount)} note={origin(r, 'amount', r.amount)} testId="review-amount" />
              <Row label="Payment date" value={formatDate(r.payment_date)} note={origin(r, 'payment_date', r.payment_date)} />
              <Row label="Method" value={METHOD[r.method]} />
              <Row label="UPI reference" value={r.upi_reference ?? 'Not given'} note={origin(r, 'upi_reference', r.upi_reference)} />
              <Row label="Paid to" value={r.recipient_name ?? 'Not given'} note={origin(r, 'recipient_name', r.recipient_name)} />
              {r.extracted?.app && <Row label="Payment app" value={r.extracted.app} note="Read from the image" />}
              {r.notes && <Row label="Notes" value={<span className="whitespace-pre-line">{r.notes}</span>} />}
            </dl>
          </Card>
          <Card title="Receipt" subtitle="Added by the worker. It supports the report but does not prove the payment.">
            {r.evidence ? <StoredReceipt id={r.id} version={r.version} alt={`Receipt added by ${r.worker_name}`} open="Open the full image" loading={<LoadingState />} failed={(e, retry) => <ErrorState error={e} onRetry={retry} />} /> : <p className="text-sm text-muted">No image was added.</p>}
          </Card>
        </div>
        <div className="space-y-6">
          {r.status === 'pending_review' && <Decide key={r.version} r={r} onReload={onReload} />}
          <Card title="History" subtitle="Every change is recorded.">
            <ol className="space-y-3">
              {r.history.map((h, i) => (
                <li key={i} className="text-sm">
                  <p className="flex flex-wrap items-baseline justify-between gap-x-3"><span className="font-medium text-navy">{humanise(h.action)} by {h.actor_name} ({h.actor_role})</span><time dateTime={h.created_at} className="text-muted">{when(h.created_at)}</time></p>
                  <p className="text-muted">{h.from_status && h.from_status !== h.to_status ? `${STATUS[h.from_status]} → ${STATUS[h.to_status]}` : `Status: ${STATUS[h.to_status]}`}{Array.isArray(h.details.changed) && `. Changed: ${h.details.changed.map((c) => c.replaceAll('_', ' ')).join(', ')}`}</p>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </>
  )
}

export function PaymentReviewDetail() {
  // Not called "id": the layout takes that for the selected applicant.
  const repayment = useRepayment(useParams().repaymentId!)
  return (
    <>
      <Link to="/lender/payments" className="inline-flex min-h-6 items-center gap-1.5 text-sm font-medium text-teal hover:underline"><ArrowLeft className="size-4" aria-hidden />All reported repayments</Link>
      <PageHeader title={repayment.data ? `Repayment reported by ${repayment.data.worker_name}` : 'Reported repayment'} subtitle={repayment.data && `Reported ${when(repayment.data.submitted_at)}`} />
      <Loaded query={repayment}>{(r) => <Review r={r} onReload={() => repayment.refetch()} />}</Loaded>
    </>
  )
}
