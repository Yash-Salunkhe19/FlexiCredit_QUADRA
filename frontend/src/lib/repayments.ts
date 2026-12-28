import type { Tone } from './status'
import type { ReportedStatus } from '@/api/types'
import { amountError } from './validate'

/** Shape checks that save a round trip. The backend repeats all of them and has the last word. */
export const MAX_RECEIPT_BYTES = 5 * 1024 * 1024
export const RECEIPT_TYPES = 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp'

export async function receiptProblem(file: File): Promise<'type' | 'size' | undefined> {
  const b = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  const text = String.fromCharCode(...b)
  const known = (b[0] === 0xff && b[1] === 0xd8) || text.startsWith('\x89PNG\r\n') || (text.startsWith('RIFF') && text.slice(8) === 'WEBP')
  if (!known) return 'type'
  if (file.size > MAX_RECEIPT_BYTES) return 'size'
}

/** Today in India, the same day the backend uses. */
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())

export const cleanAmount = (v: string) => v.replace(/[\s,₹]/g, '')
export const cleanReference = (v: string) => v.replace(/[\s-]/g, '').toUpperCase()

export type Draft = { amount: string; payment_date: string; method: 'upi' | 'bank_transfer' | 'cash'; upi_reference: string; recipient_name: string; notes: string }
export type DraftProblem = 'amount' | 'dateMissing' | 'dateFuture' | 'dateOld' | 'reference'

export function draftProblems(d: Draft, now = today()): { amount?: DraftProblem; payment_date?: DraftProblem; upi_reference?: DraftProblem } {
  const amount = cleanAmount(d.amount)
  const oldest = new Date(Date.parse(now) - 5 * 365 * 86_400_000).toISOString().slice(0, 10)
  const reference = cleanReference(d.upi_reference)
  return {
    amount: amountError(amount) || Number(amount) > 1_000_000 ? 'amount' : undefined,
    payment_date: !d.payment_date ? 'dateMissing' : d.payment_date > now ? 'dateFuture' : d.payment_date < oldest ? 'dateOld' : undefined,
    upi_reference: d.method !== 'cash' && reference && !/^[A-Z0-9]{6,35}$/.test(reference) ? 'reference' : undefined,
  }
}

export const REPAYMENT_TONE: Record<ReportedStatus, Tone> = { pending_review: 'caution', verified: 'good', rejected: 'risk' }
