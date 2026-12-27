import { useCreateAssessment } from '@/api/hooks'
import { Button } from '@/components/ui'
import { toApiError } from '@/api/client'

/** Saves a new assessment snapshot in the backend. It is not a lending decision. */
export function RunAssessment({ id, label = 'Run assessment', variant = 'primary' }: { id: string; label?: string; variant?: 'primary' | 'secondary' }) {
  const create = useCreateAssessment()
  return (
    <span className="flex items-center gap-3">
      {create.isError && <span role="alert" className="text-sm text-risk-ink">{toApiError(create.error).message}</span>}
      <Button variant={variant} busy={create.isPending} onClick={() => create.mutate(id)}>{label}</Button>
    </span>
  )
}
