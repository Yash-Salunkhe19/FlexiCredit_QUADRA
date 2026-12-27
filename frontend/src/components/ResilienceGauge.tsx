import type { Resilience } from '@/api/types'
import { plot } from '@/lib/format'
import { RESILIENCE_TONE } from '@/lib/status'

const ARC = Math.PI * 80
const STROKE = { good: 'var(--color-series-1)', caution: 'var(--color-amber)', risk: 'var(--color-risk)', neutral: 'var(--color-slate)' }

/** Half-circle gauge of the backend's documented 0-100 indicator. */
export function ResilienceGauge({ data, levelLabel, outOf = 'out of 100' }: { data: Resilience; levelLabel?: string; outOf?: string }) {
  const level = levelLabel ?? data.level ?? ''
  return (
    <div role="img" aria-label={`${data.score} ${outOf}, ${level}`} className="relative mx-auto w-full max-w-56">
      <svg viewBox="0 0 200 112" className="w-full" aria-hidden>
        <path d="M20 100a80 80 0 0 1 160 0" fill="none" stroke="var(--color-canvas)" strokeWidth="16" strokeLinecap="round" />
        <path d="M20 100a80 80 0 0 1 160 0" fill="none" stroke={STROKE[RESILIENCE_TONE[data.level ?? ''] ?? 'neutral']} strokeWidth="16" strokeLinecap="round" strokeDasharray={`${(plot(data.score) / 100) * ARC} ${ARC * 2}`} />
      </svg>
      <div className="absolute inset-x-0 bottom-0 text-center">
        <p className="num text-3xl font-semibold text-navy" data-testid="resilience">{data.score}</p>
        <p className="text-sm text-muted"><span className="capitalize">{level}</span> · {outOf}</p>
      </div>
    </div>
  )
}
