import type { Affordability } from '@/api/types'
import { formatInr, isNegative, plot } from '@/lib/format'
import { cx } from './ui'

export type FormulaLabels = { income: string; expenses: string; emi: string; buffer: string; result: string }

/**
 * Shows the backend's formula as a falling staircase. Positions are drawing geometry; every figure printed,
 * including the result, is the value the backend returned.
 */
export function FormulaBreakdown({ a, labels }: { a: Affordability; labels: FormulaLabels }) {
  const steps = [
    { label: labels.expenses, amount: a.essential_expenses },
    { label: labels.emi, amount: a.existing_emi },
    { label: labels.buffer, amount: a.liquidity_buffer },
  ]
  const low = Math.min(0, plot(a.formula_result))
  const span = Math.max(1, plot(a.conservative_income) - low)
  const at = (v: number) => `${((v - low) / span) * 100}%`
  let level = plot(a.conservative_income)
  const rows = [
    { label: labels.income, text: formatInr(a.conservative_income), left: at(0), width: at(level + low), fill: 'bg-navy', id: 'step-income', strong: true },
    ...steps.map((s, i) => {
      level -= plot(s.amount)
      return { label: s.label, text: `− ${formatInr(s.amount)}`, left: at(level), width: `${(plot(s.amount) / span) * 100}%`, fill: 'bg-[#9fb0c0]', id: `step-${i}`, strong: false }
    }),
  ]
  const negative = isNegative(a.formula_result)
  const result = plot(a.formula_result)
  return (
    <ol className="space-y-3">
      {[...rows, { label: labels.result, text: formatInr(a.formula_result), left: at(Math.min(0, result)), width: `${(Math.abs(result) / span) * 100}%`, fill: negative ? 'bg-risk' : 'bg-series-1', id: 'step-result', strong: true }].map((r) => (
        <li key={r.id} className={cx('grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5 sm:grid-cols-[190px_1fr_96px]', r.id === 'step-result' && 'border-t border-line pt-3')}>
          <span className={cx('text-sm', r.strong ? 'font-semibold text-navy' : 'text-muted')}>{r.label}</span>
          <span className="relative order-3 col-span-2 h-6 rounded-md bg-canvas sm:order-none sm:col-span-1" aria-hidden>
            <span className={cx('absolute inset-y-0 rounded-md', r.fill)} style={{ left: r.left, width: r.width, minWidth: 2 }} />
          </span>
          <span className={cx('num text-right text-sm', r.strong ? 'font-semibold text-navy' : 'text-ink')}>{r.text}</span>
        </li>
      ))}
    </ol>
  )
}
