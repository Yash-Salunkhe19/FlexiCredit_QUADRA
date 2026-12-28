import { expect, it, test } from 'vitest'
import { afterRupeeSign, parseReceipt } from './receipt'

const NOW = '2026-12-29'

it('finds the details of a typical UPI receipt', () => {
  const text = 'To FLEXI FINANCE\n₹3,800\nCompleted\n20 Dec 2026, 4:15 pm\nState Bank 4321\nUPI transaction ID\n412356789012\nGoogle Pay • flexi@okaxis'
  expect(parseReceipt(text, NOW)).toEqual({ amount: '3800', payment_date: '2026-12-20', upi_reference: '412356789012', recipient_name: 'FLEXI FINANCE', app: 'Google Pay' })
})
it('prefers the bank reference to the payment app’s own number', () => {
  const text = 'Paid to\nFLEXI FINANCE ₹3,800\nTransaction ID\nT2612201615304212345678\nUTR: 4123 5678 9012\nPowered by PhonePe'
  expect(parseReceipt(text, NOW)).toMatchObject({ upi_reference: '412356789012', recipient_name: 'FLEXI FINANCE', app: 'PhonePe', amount: '3800' })
})
test.each([
  ['Amount: Rs. 1,25,000.50', '125000.50'], ['INR 500', '500'], ['¥3,800', '3800'], ['₹3,800.00', '3800'],
  ['33,800', undefined], ['Account 4321', undefined], ['₹0', undefined], ['₹99,99,99,999', undefined], ['₹3,3800', undefined],
])('reads an amount only when a currency sign is beside it: %s', (text, amount) => expect(parseReceipt(text, NOW).amount).toBe(amount))
test.each([
  ['Dec 20, 2026', '2026-12-20'], ['20/12/2026', '2026-12-20'], ['05-11-26', '2026-11-05'], ['2026-12-20', '2026-12-20'], ['1st January 2026', '2026-01-01'],
  ['31 Feb 2026', undefined], ['30 Dec 2026', undefined], ['20 Dec', undefined],
])('reads the date in %s', (text, date) => expect(parseReceipt(text, NOW).payment_date).toBe(date))
it('finds nothing in text that is not a receipt', () => {
  expect(parseReceipt('', NOW)).toEqual({})
  expect(parseReceipt('Holiday photo\nbeach', NOW)).toEqual({})
})

/** Draws "#" as ink, three times enlarged. */
function drawing(rows: string[]) {
  const width = rows[0]!.length * 3
  const pixels = rows.flatMap((r) => Array(3).fill([...r].flatMap((c) => Array(3).fill(c === '#' ? 20 : 250)))).flat()
  return afterRupeeSign(new Uint8ClampedArray(pixels), width, rows.length * 3)
}
it('tells a rupee sign from a digit by its two bars', () => {
  const three = ['.#### ', '....# ', '..### ', '....# ', '....# ', '.#### ']
  const rupee = ['.#####', '...#..', '.#####', '...#..', '..#...', '...##.']
  expect(drawing(rupee.map((r, i) => `${r}..${three[i]}`))).toBe(18)
  expect(drawing(three.map((r) => `${r}..${r}`))).toBeNull()
  expect(drawing(rupee.map(() => '......'))).toBeNull()
})
