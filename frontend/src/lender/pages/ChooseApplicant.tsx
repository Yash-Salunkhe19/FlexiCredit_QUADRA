import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'
import { useWorkers } from '@/api/hooks'
import { Loaded, PageHeader } from '@/components/ui'
import { NAV } from '../nav'

export function ChooseApplicant({ section }: { section: string }) {
  const workers = useWorkers()
  return (
    <>
      <PageHeader title={NAV.find((n) => n.section === section)!.label} subtitle="Choose an applicant to continue." />
      <Loaded query={workers}>
        {({ items }) => (
          <ul className="card divide-y divide-line">
            {items.map((w) => (
              <li key={w.id}>
                <Link to={`/lender/${section}/${w.id}`} className="flex min-h-14 items-center justify-between px-5 hover:bg-canvas">
                  <span><span className="font-medium text-navy">{w.name}</span> <span className="text-sm text-muted">· {w.category_label}</span></span>
                  <ChevronRight className="size-4 text-slate" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Loaded>
    </>
  )
}
