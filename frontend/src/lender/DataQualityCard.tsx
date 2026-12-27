import type { CleaningSummary } from '@/api/types'
import { Card, StatusBadge } from '@/components/ui'
import { humanise } from '@/lib/format'
import { LEVEL_TONE } from '@/lib/status'

export function DataQualityCard({ data }: { data: CleaningSummary }) {
  const q = data.data_quality
  const removed = Object.entries(q.exclusions)
  const flags = Object.entries(q.flags)
  return (
    <Card title="Data quality" subtitle={`${q.usable_pct}% of records had no problems`} action={<StatusBadge tone={LEVEL_TONE[q.rating] ?? 'neutral'}>{humanise(q.rating)}</StatusBadge>}>
      <p className="text-sm text-muted">{q.counted_records} of {q.total_records} records were counted.</p>
      {removed.length > 0 && <><h3 className="mt-4 text-sm font-semibold">Left out of the totals</h3><Counts rows={removed} /></>}
      {flags.length > 0 && <><h3 className="mt-4 text-sm font-semibold">Flags</h3><Counts rows={flags} /></>}
      <h3 className="mt-4 text-sm font-semibold">Records by source</h3>
      <Counts rows={Object.entries(data.records_by_channel)} />
    </Card>
  )
}

const Counts = ({ rows }: { rows: [string, number][] }) => (
  <dl className="mt-2 space-y-1.5 text-sm">{rows.map(([k, n]) => <div key={k} className="flex justify-between gap-4"><dt className="text-muted">{humanise(k)}</dt><dd className="num font-medium text-navy">{n}</dd></div>)}</dl>
)
