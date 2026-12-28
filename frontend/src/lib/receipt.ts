/**
 * Picks the likely payment details out of the text read from a receipt. This is best effort: reading an image can
 * go wrong, so the worker always checks the result and nothing here is treated as proof.
 */
export type ReceiptDetails = { amount?: string; payment_date?: string; upi_reference?: string; recipient_name?: string; app?: string }

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const APPS: [RegExp, string][] = [[/google pay|\bg ?pay\b/i, 'Google Pay'], [/phone ?pe/i, 'PhonePe'], [/paytm/i, 'Paytm'], [/\bbhim\b/i, 'BHIM'], [/amazon pay/i, 'Amazon Pay'], [/\bcred\b/i, 'CRED'], [/whats ?app/i, 'WhatsApp Pay']]
const NUMBER = String.raw`(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)`

function iso(day: string, month: number, year: string, today: string): string | undefined {
  const y = year.length === 2 ? `20${year}` : year
  const text = `${y}-${String(month).padStart(2, '0')}-${day.padStart(2, '0')}`
  const date = new Date(`${text}T00:00:00Z`)
  if (Number.isNaN(+date) || date.toISOString().slice(0, 10) !== text || text > today) return
  return text
}

function findDate(text: string, today: string) {
  const month = `(${MONTHS.join('|')})[a-z]*`
  for (const [, d, m, y] of text.matchAll(new RegExp(String.raw`\b(\d{1,2})(?:st|nd|rd|th)?[ ,.-]*${month}[ ,.'-]*(\d{4})\b`, 'gi'))) { const x = iso(d!, MONTHS.indexOf(m!.toLowerCase()) + 1, y!, today); if (x) return x }
  for (const [, m, d, y] of text.matchAll(new RegExp(String.raw`\b${month}[ .]*(\d{1,2})(?:st|nd|rd|th)?[ ,]+(\d{4})\b`, 'gi'))) { const x = iso(d!, MONTHS.indexOf(m!.toLowerCase()) + 1, y!, today); if (x) return x }
  for (const [, y, m, d] of text.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) { const x = iso(d!, +m!, y!, today); if (x) return x }
  // Indian receipts write the day first.
  for (const [, d, m, y] of text.matchAll(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/g)) { const x = iso(d!, +m!, y!, today); if (x) return x }
}

function findReference(text: string) {
  const label = /(?:upi\s*(?:transaction|txn|ref(?:erence)?)|\butr\b|\brrn\b|bank ref(?:erence)?)\.?\s*(?:id|no|number)?[\s.:#-]*([A-Z0-9]+(?: \d{4}){0,2})/gi
  for (const [, found] of text.matchAll(label)) {
    const code = found!.replaceAll(' ', '').toUpperCase()
    if (/^[A-Z0-9]{10,35}$/.test(code) && (code.match(/\d/g)?.length ?? 0) >= 8) return code
  }
  return /(?<![\dA-Z])\d{12}(?![\dA-Z])/i.exec(text)?.[0]
}

export function findAmount(text: string) {
  // Only next to a currency sign: a number standing alone may be anything, and a wrong amount is worse than none.
  // The reader does not know the rupee sign and often sees a yen sign in its place.
  const sums = [...text.matchAll(new RegExp(String.raw`(?:[₹¥]|\brs\b\.?|\binr\b)\s*${NUMBER}(?![\d,])`, 'gi'))].map(([, n]) => n!.replaceAll(',', ''))
  return sums.find((n) => /[1-9]/.test(n) && Number(n) <= 1_000_000)?.replace(/\.0{1,2}$/, '')
}

function findRecipient(lines: string[]) {
  const at = lines.findIndex((l) => /^(?:paid to|sent to|to)\b[: ]*/i.test(l))
  if (at < 0) return
  const same = lines[at]!.replace(/^(?:paid to|sent to|to)\b[: ]*/i, '')
  const name = (same || lines[at + 1] || '').replace(/(?:[₹¥]|\brs\b|\binr\b).*$/i, '').replace(/\s[^\sA-Za-z]*[\d,.]+$/, '').trim()
  return /[A-Za-z]{2}/.test(name) ? name.slice(0, 120) : undefined
}

export function parseReceipt(text: string, today: string): ReceiptDetails {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean)
  const all = lines.join('\n')
  const found: ReceiptDetails = { amount: findAmount(all), payment_date: findDate(all, today), upi_reference: findReference(all), recipient_name: findRecipient(lines), app: APPS.find(([p]) => p.test(all))?.[1] }
  return Object.fromEntries(Object.entries(found).filter(([, v]) => v))
}

/**
 * The reader often takes the rupee sign for a digit, turning ₹3,800 into 33,800. The sign can be told apart by its
 * shape: two bars across its whole width in the upper half, which no digit has. Given the grey pixels of one word
 * (dark on light), returns where the text after the sign starts, or null if the word does not start with the sign.
 */
export function afterRupeeSign(grey: Uint8ClampedArray, width: number, height: number): number | null {
  let light = 0, dark = 255
  for (const v of grey) { if (v > light) light = v; if (v < dark) dark = v }
  if (light - dark < 60) return null
  const ink = (x: number, y: number) => grey[y * width + x]! < (light + dark) / 2
  const column = (x: number) => { for (let y = 0; y < height; y++) if (ink(x, y)) return true; return false }
  let left = 0
  while (left < width && !column(left)) left++
  let right = left
  while (right < width && column(right)) right++
  if (right >= width) return null
  let top = 0, bottom = height - 1
  const row = (y: number) => { let n = 0; for (let x = left; x < right; x++) if (ink(x, y)) n++; return n / (right - left) }
  while (top < bottom && row(top) === 0) top++
  while (bottom > top && row(bottom) === 0) bottom--
  const tall = bottom - top + 1
  if (tall < 10 || right - left < 5) return null
  const bars: number[] = []
  for (let y = top, inBar = false; y <= bottom; y++) {
    const full = row(y) >= 0.85
    if (full && !inBar) bars.push((y - top) / tall)
    inBar = full
  }
  return bars.length === 2 && bars[0]! < 0.12 && bars[1]! > 0.15 && bars[1]! < 0.45 ? right : null
}
