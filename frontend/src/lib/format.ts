/**
 * Display helpers. Amounts arrive from the backend as strings such as "4500.00" and are formatted as text,
 * so nothing is rounded on the way to the screen.
 */
export type Money = string | null | undefined

export function formatInr(value: Money, options: { sign?: boolean } = {}): string {
  if (value == null) return '—'
  const match = /^([+-]?)(\d+)(?:\.(\d+))?$/.exec(value)
  if (!match) return '—'
  const [, sign, rupees = '0', paise = ''] = match
  const tail = rupees.slice(-3)
  const head = rupees.slice(0, -3).replace(/\B(?=(\d{2})+$)/g, ',')
  const isZero = /^0*$/.test(rupees + paise)
  const prefix = isZero ? '' : sign === '-' ? '−' : options.sign ? '+' : ''
  return `${prefix}₹${head ? `${head},` : ''}${tail}${/[1-9]/.test(paise) ? `.${paise.padEnd(2, '0').slice(0, 2)}` : ''}`
}

/** An amount as a person would type it: "3800.00" -> "3800". */
export const toInput = (value: Money): string => (value ?? '').replace(/\.00$/, '')

/** For chart geometry only. Displayed figures always use the original string. */
export const plot = (value: Money): number => Number(value ?? 0)

export const isNegative = (value: Money): boolean => !!value && value.startsWith('-') && /[1-9]/.test(value)

const toPaise = (v: string) => {
  const [, sign, r, p = ''] = /^(-?)(\d+)(?:\.(\d+))?$/.exec(v)!
  return BigInt(`${sign}${r}${p.padEnd(2, '0').slice(0, 2)}`)
}

/** Change between two figures the backend returned, e.g. original and simulated. Exact, for display. */
export function change(from: Money, to: Money): string | null {
  if (from == null || to == null) return null
  const d = toPaise(to) - toPaise(from)
  const abs = (d < 0n ? -d : d).toString().padStart(3, '0')
  return `${d < 0n ? '-' : ''}${abs.slice(0, -2)}.${abs.slice(-2)}`
}

/** Backend sentences write amounts as "Rs 4500.00"; show them the way the rest of the screen does. */
export const withRupees = (text: string): string => text.replace(/Rs (-?\d+(?:\.\d+)?)/g, (_, v: string) => formatInr(v))

export function formatMonth(iso: string, locale = 'en-IN', month: 'short' | 'long' = 'short'): string {
  return new Intl.DateTimeFormat(locale, { month, year: 'numeric', timeZone: 'UTC', numberingSystem: 'latn' }).format(new Date(`${iso}T00:00:00Z`))
}

export function formatDate(iso: string | null | undefined, locale = 'en-IN'): string {
  if (!iso) return '—'
  const date = new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso)
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: iso.length === 10 ? 'UTC' : undefined, numberingSystem: 'latn' }).format(date)
}

/** Compact axis labels: 45000 -> ₹45K, 150000 -> ₹1.5L. */
export function axisInr(v: number): string {
  const abs = Math.abs(v)
  const text = abs >= 1e5 ? `${+(abs / 1e5).toFixed(1)}L` : abs >= 1e3 ? `${+(abs / 1e3).toFixed(1)}K` : `${abs}`
  return `${v < 0 ? '−' : ''}₹${text}`
}

/** "earned_income" -> "Earned income" */
export const humanise = (code: string): string => {
  const text = code.replaceAll('_', ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}
