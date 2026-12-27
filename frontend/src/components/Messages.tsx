import { Check } from 'lucide-react'
import type { Message } from '@/api/types'

export function MessageList({ items, empty }: { items: Message[]; empty?: string }) {
  if (!items.length) return <p className="text-sm text-muted">{empty}</p>
  return (
    <ul className="space-y-2.5">
      {items.map((m, i) => (
        <li key={i} className="flex gap-2.5 text-sm leading-relaxed"><Check className="mt-1 size-3.5 shrink-0 text-teal" aria-hidden />{m.text}</li>
      ))}
    </ul>
  )
}
