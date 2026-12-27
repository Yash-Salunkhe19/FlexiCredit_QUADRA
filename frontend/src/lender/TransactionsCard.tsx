import { useState } from 'react'
import { useTransactions } from '@/api/hooks'
import { DataTable } from '@/components/charts'
import { Button, Card, EmptyState, Loaded, StatusBadge } from '@/components/ui'
import { formatDate, formatInr, humanise } from '@/lib/format'

const PAGE = 10
const KINDS = ['earned_income', 'work_cost', 'essential_expense', 'discretionary_expense', 'emi_payment', 'self_transfer', 'loan_disbursement', 'excluded']

export function TransactionsCard({ id }: { id: string }) {
  const [kind, setKind] = useState('')
  const [offset, setOffset] = useState(0)
  const query = useTransactions(id, kind, offset, PAGE)
  return (
    <Card title="Transactions" subtitle="Each record's origin and how the engine treated it. Descriptions are hidden from lenders.">
      <select aria-label="Transaction type" value={kind} onChange={(e) => { setKind(e.target.value); setOffset(0) }} className="mb-4 h-10 rounded-xl border border-line bg-white px-3 text-sm">
        <option value="">All types</option>{KINDS.map((k) => <option key={k} value={k}>{humanise(k)}</option>)}
      </select>
      <Loaded query={query}>
        {({ items, total }) => total === 0 ? <EmptyState title="No records of this type" /> : (
          <>
            <DataTable caption="Transactions" rows={items} columns={[
              { header: 'Date', cell: (t) => <span className="whitespace-nowrap">{formatDate(t.txn_date)}<span className="block text-xs text-muted sm:hidden">{humanise(t.channel)}</span></span> },
              { header: 'Source', wide: true, cell: (t) => humanise(t.channel) },
              { header: 'Category', wide: true, cell: (t) => (t.category ? humanise(t.category) : 'Missing') },
              { header: 'Treated as', cell: (t) => (t.classification === 'excluded' ? <><StatusBadge tone="caution">Excluded</StatusBadge><span className="mt-1 block text-xs text-muted sm:hidden">{humanise(t.reason)}</span></> : humanise(t.classification)) },
              { header: 'Reason', wide: true, cell: (t) => humanise(t.reason) },
              { header: 'Amount', align: 'right', cell: (t) => (t.amount == null ? 'Missing' : `${t.direction === 'debit' ? '−' : t.direction === 'credit' ? '+' : ''}${formatInr(t.amount)}`) },
            ]} />
            <div className="mt-4 flex items-center justify-between gap-3 text-sm text-muted">
              <span role="status">{offset + 1}–{Math.min(offset + PAGE, total)} of {total}</span>
              <span className="flex gap-2">
                <Button variant="secondary" disabled={offset === 0} onClick={() => setOffset(offset - PAGE)}>Previous</Button>
                <Button variant="secondary" disabled={offset + PAGE >= total} onClick={() => setOffset(offset + PAGE)}>Next</Button>
              </span>
            </div>
          </>
        )}
      </Loaded>
    </Card>
  )
}
