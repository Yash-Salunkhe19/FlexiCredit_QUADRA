/** Maps backend status codes to wording and colour. No thresholds live here: the backend decides the status. */
export type Tone = 'good' | 'caution' | 'risk' | 'neutral'

export const OUTCOMES: Record<string, { label: string; tone: Tone }> = {
  within_capacity: { label: 'Within capacity', tone: 'good' },
  conditional: { label: 'Conditional', tone: 'caution' },
  outside_capacity: { label: 'Outside capacity', tone: 'risk' },
  no_proposed_emi: { label: 'No EMI proposed', tone: 'neutral' },
  insufficient_data: { label: 'More data needed', tone: 'neutral' },
  not_assessed: { label: 'Not assessed', tone: 'neutral' },
}

export const AFFORDABILITY: Record<string, { label: string; tone: Tone }> = {
  within_maximum: { label: 'Within the maximum', tone: 'good' },
  at_maximum: { label: 'At the maximum', tone: 'caution' },
  exceeds_maximum: { label: 'Above the maximum', tone: 'risk' },
  no_capacity: { label: 'No capacity', tone: 'risk' },
  no_proposed_emi: { label: 'No EMI proposed', tone: 'neutral' },
  insufficient_data: { label: 'More data needed', tone: 'neutral' },
}

export const SCENARIO: Record<string, { label: string; tone: Tone }> = {
  above_buffer: { label: 'Buffer kept', tone: 'good' },
  uses_buffer: { label: 'Uses the buffer', tone: 'caution' },
  cash_shortfall: { label: 'Liquidity shortfall', tone: 'risk' },
}

export const LEVEL_TONE: Record<string, Tone> = {
  low: 'good', moderate: 'caution', high: 'risk', good: 'good', fair: 'caution', poor: 'risk',
}

export const RESILIENCE_TONE: Record<string, Tone> = { low: 'risk', moderate: 'caution', strong: 'good' }

export const describe = (map: Record<string, { label: string; tone: Tone }>, code: string) =>
  map[code] ?? { label: code, tone: 'neutral' as Tone }
