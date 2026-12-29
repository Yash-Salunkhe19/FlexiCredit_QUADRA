import { ImagePlus, ScanText } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router'
import { useRepayment, useSaveRepayment } from '@/api/hooks'
import type { Extracted, ReportedDetail } from '@/api/types'
import { TextField } from '@/components/fields'
import { ReceiptPicture, StoredReceipt } from '@/components/receipt'
import { Button, LoadingState, Notice } from '@/components/ui'
import { formatDate, formatInr, toInput } from '@/lib/format'
import { cleanAmount, cleanReference, type Draft, draftProblems, RECEIPT_TYPES, receiptProblem, today } from '@/lib/repayments'
import { noErrors } from '@/lib/validate'
import { useI18n } from '../i18n'
import { Failed, Go, Loaded, Pair, Panel, Pills, Title } from '../parts'
import { problemText, short, Status } from './Repayments'

type Reading = { state: 'idle' } | { state: 'busy'; share: number | null } | { state: 'done' | 'nothing' | 'failed' }
type Read = 'amount' | 'payment_date' | 'upi_reference' | 'recipient_name'
const READ: Read[] = ['amount', 'payment_date', 'upi_reference', 'recipient_name']
const EMPTY: Draft = { amount: '', payment_date: '', method: 'upi', upi_reference: '', recipient_name: '', notes: '' }

/** Moves focus to the new step, so nobody is left at the bottom of a page that has changed. */
function Step({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { window.scrollTo(0, 0); box.current?.focus({ preventScroll: true }) }, [])
  return <div ref={box} tabIndex={-1} className="space-y-5 outline-none">{children}</div>
}

function RepaymentForm({ existing }: { existing?: ReportedDetail }) {
  const { t, locale } = useI18n()
  const [step, setStep] = useState<'fill' | 'check'>('fill')
  const [draft, setDraft] = useState<Draft>(() => existing ? { ...EMPTY, ...existing, amount: toInput(existing.amount), upi_reference: existing.upi_reference ?? '', recipient_name: existing.recipient_name ?? '', notes: existing.notes ?? '' } : EMPTY)
  const [file, setFile] = useState<File | null>(null)
  const [kept, setKept] = useState(!!existing?.evidence)
  const [extracted, setExtracted] = useState<Extracted | null>(existing?.extracted ?? null)
  const [fileError, setFileError] = useState<'type' | 'size'>()
  const [reading, setReading] = useState<Reading>({ state: 'idle' })
  const [tried, setTried] = useState(false)
  const [sure, setSure] = useState(false)
  const save = useSaveRepayment()
  const picker = useRef<HTMLInputElement>(null)
  const job = useRef<AbortController>(null)
  useEffect(() => () => job.current?.abort(), [])

  const problems = draftProblems(draft)
  const say = (key: keyof typeof problems) => (tried && problems[key] ? t.repay.errors[problems[key]] : undefined)
  const set = (key: keyof Draft) => (value: string) => setDraft((d) => ({ ...d, [key]: value }))
  const untouched = (key: Read, d: Draft) => !!extracted?.[key] && d[key] === extracted[key]
  const hint = (key: Read) => (untouched(key, draft) ? t.repay.fromImage : undefined)
  const cash = draft.method === 'cash'

  function forgetImage() {
    job.current?.abort()
    setReading({ state: 'idle' })
    // What came from the old image goes with it; anything the worker typed or corrected stays.
    if (file) setDraft((d) => { const next = { ...d }; for (const k of READ) if (untouched(k, d)) next[k] = ''; return next })
    setExtracted(null)
    setFile(null)
    setKept(false)
    setFileError(undefined)
  }
  async function choose(chosen: File | undefined) {
    if (!chosen) return
    const problem = await receiptProblem(chosen)
    if (problem) return setFileError(problem)
    forgetImage()
    setFile(chosen)
  }
  async function read() {
    if (!file) return
    const own = (job.current = new AbortController())
    setReading({ state: 'busy', share: null })
    try {
      const { readReceipt } = await import('@/lib/ocr')
      const found = await readReceipt(file, today(), (share) => { if (!own.signal.aborted) setReading({ state: 'busy', share }) }, own.signal)
      if (own.signal.aborted) return
      if (Object.keys(found).length === 0) return setReading({ state: 'nothing' })
      setExtracted(found)
      setDraft((d) => { const next = { ...d }; for (const k of READ) if (!d[k].trim() && found[k]) next[k] = found[k]; return next })
      setReading({ state: 'done' })
    } catch {
      if (!own.signal.aborted) setReading({ state: 'failed' })
    }
  }
  function submit() {
    save.mutate({
      id: existing?.id,
      receipt: file,
      details: {
        amount: cleanAmount(draft.amount), payment_date: draft.payment_date, method: draft.method, upi_reference: cash ? null : cleanReference(draft.upi_reference) || null,
        recipient_name: draft.recipient_name.trim() || null, notes: draft.notes.trim() || null, extracted, details_confirmed: true,
        ...(existing && { version: existing.version, remove_evidence: !file && !kept && !!existing.evidence }),
      },
    })
  }

  const picture = file ? <ReceiptPicture file={file} alt={t.repay.preview} />
    : kept && existing ? <StoredReceipt id={existing.id} version={existing.version} alt={t.repay.preview} open={t.repay.openReceipt} loading={<LoadingState label={t.common.loading} />} failed={(e, retry) => <Failed error={e} onRetry={retry} />} /> : null

  if (save.isSuccess) {
    const r = save.data
    return (
      <Step key="done">
        <div role="status"><Notice tone="good" title={existing ? t.repay.saved : t.repay.sent}>{t.repay.sentText}</Notice></div>
        <Panel title={t.repay.details}>
          <dl className="divide-y divide-line"><Pair label={short(t.repay.amount)} value={formatInr(r.amount)} testId="repay-amount" /><Pair label={t.repay.date} value={formatDate(r.payment_date, locale)} /></dl>
          <div className="mt-3"><Status status={r.status} /></div>
        </Panel>
        <Go to="/worker/repayments">{t.repay.seeAll}</Go>
      </Step>
    )
  }

  if (step === 'check') {
    return (
      <Step key="check">
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <Panel title={t.repay.checkTitle} subtitle={t.repay.checkText}>
            <dl className="divide-y divide-line">
              <Pair label={short(t.repay.amount)} value={formatInr(cleanAmount(draft.amount))} testId="repay-amount" />
              <Pair label={t.repay.date} value={formatDate(draft.payment_date, locale)} />
              <Pair label={t.repay.how} value={t.repay.method[draft.method]} />
              {!cash && <Pair label={short(t.repay.reference)} value={<span className="break-all">{cleanReference(draft.upi_reference) || t.repay.none}</span>} />}
              <Pair label={short(t.repay.recipient)} value={<span className="wrap-anywhere">{draft.recipient_name.trim() || t.repay.none}</span>} />
            </dl>
            {draft.notes.trim() && <p className="mt-3 whitespace-pre-line wrap-anywhere rounded-2xl bg-canvas p-4">{draft.notes.trim()}</p>}
            <label className="mt-4 flex min-h-11 cursor-pointer items-start gap-3 rounded-2xl border-2 border-line p-3 font-medium text-navy has-checked:border-teal has-checked:bg-mint">
              <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} className="mt-1 size-4 shrink-0 accent-teal" />{t.repay.confirm}
            </label>
            {save.isError && <div role="alert" className="mt-4"><Notice tone="risk" title={t.repay.errors.title}>{problemText(t, save.error)}</Notice></div>}
            <div className="mt-4 flex flex-wrap gap-3">
              <Button className="min-h-11" disabled={!sure} busy={save.isPending} onClick={submit}>{existing ? t.repay.save : t.repay.send}</Button>
              <Button className="min-h-11" variant="secondary" disabled={save.isPending} onClick={() => { save.reset(); setSure(false); setStep('fill') }}>{t.repay.change}</Button>
            </div>
          </Panel>
          <Panel title={t.repay.preview}>{picture ?? <p className="text-muted">{t.repay.noReceipt}</p>}</Panel>
        </div>
      </Step>
    )
  }

  return (
    <Step key="fill">
      <form noValidate className="grid items-start gap-5 lg:grid-cols-2" onSubmit={(e) => {
        e.preventDefault()
        setTried(true)
        if (noErrors(problems)) { job.current?.abort(); setReading((r) => (r.state === 'busy' ? { state: 'idle' } : r)); return setStep('check') }
        const form = e.currentTarget
        requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid=true]')?.focus())
      }}>
        <Panel title={t.repay.receipt} subtitle={t.repay.receiptHint}>
          <div className="space-y-4">
            <p className="text-sm text-muted">{t.repay.demo}</p>
            {picture}
            <input ref={picker} type="file" accept={RECEIPT_TYPES} aria-label={t.repay.receipt} className="sr-only" tabIndex={-1} onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = '' }} />
            <div className="flex flex-wrap gap-3">
              <Button variant="secondary" className="min-h-11" onClick={() => picker.current?.click()}><ImagePlus className="size-4" aria-hidden />{picture ? t.repay.replace : t.repay.choose}</Button>
              {picture && <Button variant="quiet" className="min-h-11" onClick={forgetImage}>{t.repay.remove}</Button>}
            </div>
            {fileError && <div role="alert"><Notice tone="risk">{t.repay.errors[fileError]}</Notice></div>}
            {file && (
              <div role="status" className="space-y-3">
                {reading.state === 'busy' ? (
                  <>
                    <p className="font-medium text-navy">{reading.share == null ? `${t.repay.preparing}…` : t.repay.reading(String(Math.round(reading.share * 100)))}</p>
                    <span className="block h-2 rounded-full bg-line" aria-hidden><span className="block h-full rounded-full bg-teal" style={{ width: `${(reading.share ?? 0) * 100}%` }} /></span>
                    <Button variant="quiet" className="min-h-11" onClick={() => { job.current?.abort(); setReading({ state: 'idle' }) }}>{t.repay.stop}</Button>
                  </>
                ) : reading.state === 'done' ? <Notice tone="caution">{t.repay.readDone}</Notice>
                  : <>
                    {reading.state !== 'idle' && <Notice tone="caution">{reading.state === 'nothing' ? t.repay.readNothing : t.repay.readFailed}</Notice>}
                    <Button variant="secondary" className="min-h-11" onClick={read}><ScanText className="size-4" aria-hidden />{t.repay.read}</Button>
                    <p className="text-sm text-muted">{t.repay.readHint}</p>
                  </>}
              </div>
            )}
          </div>
        </Panel>
        <Panel title={t.repay.details}>
          <div className="space-y-4">
            <TextField label={t.repay.amount} value={draft.amount} onChange={set('amount')} error={say('amount')} hint={hint('amount')} maxLength={20} />
            <TextField label={t.repay.date} type="date" max={today()} value={draft.payment_date} onChange={set('payment_date')} error={say('payment_date')} hint={hint('payment_date')} />
            <div><p className="mb-1.5 text-sm font-medium text-navy" aria-hidden>{t.repay.how}</p><Pills legend={t.repay.how} name="method" value={draft.method} onChange={(method) => setDraft((d) => ({ ...d, method }))} options={(['upi', 'bank_transfer', 'cash'] as const).map((value) => ({ value, label: t.repay.method[value] }))} /></div>
            {!cash && <TextField label={t.repay.reference} value={draft.upi_reference} onChange={set('upi_reference')} error={say('upi_reference')} hint={hint('upi_reference') ?? t.repay.referenceHint} maxLength={50} />}
            <TextField label={t.repay.recipient} value={draft.recipient_name} onChange={set('recipient_name')} hint={hint('recipient_name')} maxLength={120} />
            <TextField label={t.repay.notes} rows={3} value={draft.notes} onChange={set('notes')} maxLength={500} />
            <Button type="submit" className="min-h-11 w-full">{t.repay.next}</Button>
          </div>
        </Panel>
      </form>
    </Step>
  )
}

export function NewRepayment() {
  const { t } = useI18n()
  return <><Title back="/worker/repayments">{t.repay.add}</Title><RepaymentForm /></>
}

export function EditRepayment() {
  const { t } = useI18n()
  const id = useParams().id!
  const repayment = useRepayment(id)
  // Keeps the version the worker started from, so a change made meanwhile elsewhere is noticed rather than overwritten.
  const [start, setStart] = useState<ReportedDetail>()
  useEffect(() => { if (repayment.data && !repayment.isFetching) setStart((s) => s ?? repayment.data) }, [repayment.data, repayment.isFetching])
  return (
    <>
      <Title back={`/worker/repayments/${id}`}>{t.repay.editTitle}</Title>
      {start ? (start.status === 'pending_review' ? <RepaymentForm existing={start} /> : <Notice tone="caution">{t.repay.errors.reviewed}</Notice>) : <Loaded query={repayment}>{() => <LoadingState label={t.common.loading} />}</Loaded>}
    </>
  )
}
