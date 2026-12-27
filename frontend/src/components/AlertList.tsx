import { AlertTriangle, CircleAlert } from 'lucide-react'
import type { Alert } from '@/api/types'
import { cx } from './ui'

type Labels = { none: string; warning: string; critical: string }
const ENGLISH: Labels = { none: 'No current alerts.', warning: 'Worth watching', critical: 'Needs attention' }

export function AlertList({ alerts, labels = ENGLISH }: { alerts: Alert[]; labels?: Labels }) {
  if (!alerts.length) return <p className="text-sm text-muted">{labels.none}</p>
  return (
    <ul className="space-y-2">
      {alerts.map((a, i) => {
        const critical = a.severity === 'critical'
        const Icon = critical ? CircleAlert : AlertTriangle
        return (
          <li key={i} className={cx('flex gap-3 rounded-xl p-3 text-sm', critical ? 'bg-risk-tint' : 'bg-amber-tint')}>
            <Icon className={cx('mt-0.5 size-4 shrink-0', critical ? 'text-risk-ink' : 'text-amber-ink')} aria-hidden />
            <div>
              <p className={cx('text-xs font-semibold', critical ? 'text-risk-ink' : 'text-amber-ink')}>{critical ? labels.critical : labels.warning}</p>
              <p className="mt-0.5 leading-relaxed text-ink">{a.message.text}</p>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
