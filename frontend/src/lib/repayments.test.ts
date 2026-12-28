import { expect, it, test } from 'vitest'
import { cleanAmount, cleanReference, draftProblems, MAX_RECEIPT_BYTES, receiptProblem } from './repayments'

const file = (start: number[] | string, size = 100) => {
  const head = typeof start === 'string' ? new TextEncoder().encode(start) : new Uint8Array(start)
  return new File([head, new Uint8Array(size - head.length)], 'photo.png', { type: 'image/png' })
}
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

it('judges an image by its content, not by its name', async () => {
  expect(await receiptProblem(file(PNG))).toBeUndefined()
  expect(await receiptProblem(file([0xff, 0xd8, 0xff]))).toBeUndefined()
  expect(await receiptProblem(file('RIFF0000WEBP'))).toBeUndefined()
  for (const other of ['%PDF-1.7', 'GIF89a', '<svg xmlns=', 'RIFF0000WAVE']) expect(await receiptProblem(file(other))).toBe('type')
  expect(await receiptProblem(new File([], 'empty.png'))).toBe('type')
})
it('allows exactly 5 MB', async () => {
  expect(await receiptProblem(file(PNG, MAX_RECEIPT_BYTES))).toBeUndefined()
  expect(await receiptProblem(file(PNG, MAX_RECEIPT_BYTES + 1))).toBe('size')
})

const good = { amount: '₹3,800', payment_date: '2026-12-20', method: 'upi' as const, upi_reference: '4123 5678-9012', recipient_name: '', notes: '' }
const NOW = '2026-12-29'
it('accepts amounts and references the way people write them', () => {
  expect(draftProblems(good, NOW)).toEqual({ amount: undefined, payment_date: undefined, upi_reference: undefined })
  expect([cleanAmount(good.amount), cleanReference(good.upi_reference)]).toEqual(['3800', '412356789012'])
})
test.each([
  [{ amount: '' }, { amount: 'amount' }], [{ amount: '0' }, { amount: 'amount' }], [{ amount: '-5' }, { amount: 'amount' }], [{ amount: '1.999' }, { amount: 'amount' }],
  [{ amount: '1000000' }, {}], [{ amount: '1000000.01' }, { amount: 'amount' }],
  [{ payment_date: '' }, { payment_date: 'dateMissing' }], [{ payment_date: '2026-12-30' }, { payment_date: 'dateFuture' }], [{ payment_date: '2020-01-01' }, { payment_date: 'dateOld' }],
  [{ payment_date: NOW }, {}], [{ upi_reference: '123' }, { upi_reference: 'reference' }], [{ upi_reference: '' }, {}], [{ upi_reference: '123', method: 'cash' as const }, {}],
])('checks %o', (change, problems) => expect(JSON.parse(JSON.stringify(draftProblems({ ...good, ...change }, NOW)))).toEqual(problems))
