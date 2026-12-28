import { type ReactNode, useId } from 'react'
import { cx } from './ui'

const input = 'h-10 w-full min-w-0 rounded-xl border bg-white px-3 num aria-invalid:border-risk'

function Wrap({ id, label, error, hint, children }: { id: string; label: ReactNode; error?: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-navy">{label}</label>
      {children}
      {hint && !error && <p id={`${id}-hint`} className="mt-1 text-xs text-muted">{hint}</p>}
      {error && <p id={`${id}-hint`} role="alert" className="mt-1 text-sm text-risk-ink">{error}</p>}
    </div>
  )
}

type Field = { label: ReactNode; value: string; onChange: (value: string) => void; error?: string; hint?: ReactNode }

/** A typed amount. The text is sent to the backend as it is, never recalculated. */
export function AmountField({ label, value, onChange, error, hint, list }: Field & { /** Several amounts, so spaces between them are kept. */ list?: boolean }) {
  const id = useId()
  return (
    <Wrap id={id} label={label} error={error} hint={hint}>
      <input id={id} inputMode="decimal" autoComplete="off" value={value} onChange={(e) => onChange(list ? e.target.value : e.target.value.trim())}
        aria-invalid={!!error} aria-describedby={error || hint ? `${id}-hint` : undefined} className={cx(input, 'border-line')} />
    </Wrap>
  )
}

/** A slider with a number box beside it, so a value can be dragged or typed. */
export function SliderField({ label, value, onChange, error, hint, max, step = 1, unit, sliderWord = 'slider' }: Field & { max: number; step?: number; unit: string; sliderWord?: string }) {
  const id = useId()
  const at = Number(value)
  return (
    <Wrap id={id} label={label} error={error} hint={hint}>
      <div className="flex items-center gap-3">
        <input type="range" aria-label={`${label} ${sliderWord}`} min={0} max={max} step={step} value={Number.isFinite(at) ? at : 0} aria-valuetext={`${Number.isFinite(at) ? at : 0} ${unit}`} onChange={(e) => onChange(e.target.value)} className="h-10 min-w-0 flex-1" />
        <span className="flex w-24 shrink-0 items-center gap-1.5 text-sm text-muted">
          <input id={id} inputMode="numeric" autoComplete="off" value={value} onChange={(e) => onChange(e.target.value.trim())}
            aria-invalid={!!error} aria-describedby={error || hint ? `${id}-hint` : undefined} className={cx(input, 'border-line px-2 text-right text-ink')} />
          {unit}
        </span>
      </div>
    </Wrap>
  )
}

/** One choice from a few, as native radio buttons. */
export function Choices<V extends string>({ legend, name, value, onChange, options }: { legend: string; name: string; value: V; onChange: (v: V) => void; options: { value: V; label: string; hint?: string }[] }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-navy">{legend}</legend>
      <div className="grid gap-2">
        {options.map((o) => (
          <label key={o.value} className={cx('flex cursor-pointer gap-3 rounded-xl border px-3 py-2.5 text-sm', o.value === value ? 'border-teal bg-mint' : 'border-line hover:bg-canvas')}>
            <input type="radio" name={name} value={o.value} checked={o.value === value} onChange={() => onChange(o.value)} className="mt-0.5 accent-teal" />
            <span><span className="font-medium text-navy">{o.label}</span>{o.hint && <span className="block text-xs text-muted">{o.hint}</span>}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** Plain text, a longer note or a date. */
export function TextField({ label, value, onChange, error, hint, type = 'text', rows, max, maxLength }: Field & { type?: 'text' | 'date'; rows?: number; max?: string; maxLength?: number }) {
  const id = useId()
  const shared = { id, value, maxLength, 'aria-invalid': !!error, 'aria-describedby': error || hint ? `${id}-hint` : undefined }
  return (
    <Wrap id={id} label={label} error={error} hint={hint}>
      {rows ? <textarea {...shared} rows={rows} onChange={(e) => onChange(e.target.value)} className={cx(input, 'h-auto border-line py-2')} />
        : <input {...shared} type={type} max={max} autoComplete="off" onChange={(e) => onChange(e.target.value)} className={cx(input, 'border-line')} />}
    </Wrap>
  )
}
