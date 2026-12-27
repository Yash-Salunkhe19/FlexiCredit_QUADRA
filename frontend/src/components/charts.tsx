import { Table2, ChartNoAxesColumn } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, LabelList, Line, LineChart, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Money } from '@/lib/format'
import { axisInr, formatInr, plot } from '@/lib/format'
import { Card, cx } from './ui'

export const SERIES = ['var(--color-series-1)', 'var(--color-series-2)', 'var(--color-series-3)', 'var(--color-series-4)']
const NEUTRAL = '#8b98a7'
const tick = { fontSize: 12, fill: 'var(--color-muted)' }
const plain = { axisLine: false, tickLine: false, tick }
const REF = { stroke: 'var(--color-muted)', strokeWidth: 1.5, strokeDasharray: '6 4' }

export type Column<R> = { header: string; cell: (row: R) => ReactNode; align?: 'right'; /** Left out on phones, where the row must fit; 'xl' leaves it out on tablets too. */ wide?: boolean | 'xl' }

export function DataTable<R>({ rows, columns, caption }: { rows: R[]; columns: Column<R>[]; caption: string }) {
  return (
    <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label={caption}>
      <table className="w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-line text-left text-muted">
            {columns.map((c) => <th key={c.header} scope="col" className={cx('py-2 pr-4 align-bottom font-medium last:pr-0', c.align && 'text-right', c.wide && (c.wide === 'xl' ? 'hidden xl:table-cell' : 'hidden sm:table-cell'))}>{c.header}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-b border-line/60 last:border-0">
              {columns.map((c) => <td key={c.header} className={cx('py-2.5 pr-4 last:pr-0', c.align && 'num whitespace-nowrap text-right', c.wide && (c.wide === 'xl' ? 'hidden xl:table-cell' : 'hidden sm:table-cell'))}>{c.cell(row)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** A chart that can always be read as a table instead. */
export function ChartCard<R>({ title, subtitle, rows, columns, children, footer, className, labels = { chart: 'Show chart', table: 'Show table' } }: {
  title: string; subtitle?: ReactNode; rows: R[]; columns: Column<R>[]; children: ReactNode; footer?: ReactNode; className?: string; labels?: { chart: string; table: string }
}) {
  const [table, setTable] = useState(false)
  const Icon = table ? ChartNoAxesColumn : Table2
  const label = table ? labels.chart : labels.table
  return (
    <Card title={title} subtitle={subtitle} className={className} action={
      <button type="button" onClick={() => setTable(!table)} aria-label={`${label}: ${title}`} title={label}
        className="grid size-9 place-items-center rounded-lg text-muted hover:bg-canvas hover:text-navy"><Icon className="size-4" aria-hidden /></button>
    }>
      {table ? <DataTable rows={rows} columns={columns} caption={title} /> : children}
      {footer && <div className="mt-4 border-t border-line pt-3 text-sm text-muted">{footer}</div>}
    </Card>
  )
}

function Tip({ title, rows }: { title: ReactNode; rows: { label: string; value: string; colour?: string }[] }) {
  return (
    <div className="rounded-xl border border-line bg-white px-3 py-2 text-sm shadow-lg">
      <p className="font-medium text-navy">{title}</p>
      {rows.map((r) => (
        <p key={r.label} className="mt-1 flex items-center justify-between gap-4 text-muted">
          <span className="flex items-center gap-2">{r.colour && <span className="h-0.5 w-3 rounded" style={{ background: r.colour }} />}{r.label}</span>
          <span className="num font-medium text-ink">{r.value}</span>
        </p>
      ))}
    </div>
  )
}

function Frame({ label, height, children }: { label: string; height: number; children: ReactNode }) {
  return (
    <div role="img" aria-label={label} style={{ height }} className="w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">{children as never}</ResponsiveContainer>
    </div>
  )
}

export type Slice = { name: string; value: number; display: string; colour?: string }

export function Donut({ slices, centre, label, size = 168 }: { slices: Slice[]; centre?: ReactNode; label: string; size?: number }) {
  const data = slices.map((s, i) => ({ ...s, colour: s.colour ?? SERIES[i] ?? NEUTRAL }))
  return (
    <div className="flex flex-wrap items-center gap-6">
      <div className="relative shrink-0" style={{ width: size }}>
        <Frame label={`${label}: ${data.map((d) => `${d.name} ${d.display}`).join(', ')}`} height={size}>
          <PieChart accessibilityLayer={false}>
            <Tooltip content={({ payload }) => (payload?.[0] ? <Tip title={payload[0].payload.name} rows={[{ label: 'Share', value: payload[0].payload.display }]} /> : null)} />
            <Pie data={data} dataKey="value" nameKey="name" innerRadius="70%" outerRadius="100%" startAngle={90} endAngle={-270} stroke="#fff" strokeWidth={2} isAnimationActive={false} rootTabIndex={-1}>
              {data.map((d) => <Cell key={d.name} fill={d.colour} />)}
            </Pie>
          </PieChart>
        </Frame>
        {centre && <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">{centre}</div>}
      </div>
      <ul className="min-w-44 flex-1 space-y-2.5 text-sm">
        {data.map((d) => (
          <li key={d.name} className="flex items-center gap-2.5">
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: d.colour }} aria-hidden />
            <span className="min-w-0 flex-1 text-ink">{d.name}</span>
            <span className="num font-medium text-navy">{d.display}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export type Reference = { label: string; value: Money }

/** Monthly amounts as columns, with named reference lines such as average and P25. */
export function MonthlyColumns({ data, references = [], label, height = 280, seriesName = 'Net earnings' }: {
  data: { month: string; amount: string }[]; references?: Reference[]; label: string; height?: number; seriesName?: string
}) {
  const rows = data.map((d) => ({ ...d, value: plot(d.amount) }))
  const refs = references.filter((r) => r.value != null)
  return (
    <>
      <Frame label={`${label}: ${[...rows.map((r) => `${r.month} ${formatInr(r.amount)}`), ...refs.map((r) => `${r.label} ${formatInr(r.value)}`)].join(', ')}`} height={height}>
        <BarChart data={rows} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} accessibilityLayer={false}>
          <CartesianGrid vertical={false} stroke="var(--color-line)" />
          <XAxis dataKey="month" {...plain} minTickGap={12} />
          <YAxis {...plain} width={48} tickFormatter={axisInr} />
          <Tooltip cursor={{ fill: 'var(--color-canvas)' }} content={({ payload }) => (payload?.[0] ? (
            <Tip title={payload[0].payload.month} rows={[{ label: seriesName, value: formatInr(payload[0].payload.amount), colour: SERIES[0] }, ...refs.map((r) => ({ label: r.label, value: formatInr(r.value) }))]} />
          ) : null)} />
          <Bar dataKey="value" fill={SERIES[0]} maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          {refs.map((r, i) => <ReferenceLine key={r.label} y={plot(r.value)} {...REF} stroke={i ? 'var(--color-amber-ink)' : 'var(--color-navy)'} />)}
        </BarChart>
      </Frame>
      {refs.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted">
          {refs.map((r, i) => (
            <li key={r.label} className="flex items-center gap-2">
              <span className="w-5 border-t-2 border-dashed" style={{ borderColor: i ? 'var(--color-amber-ink)' : 'var(--color-navy)' }} aria-hidden />
              {r.label} <span className="num font-medium text-ink">{formatInr(r.value)}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

/** Lines over months. Each series is one entity with a fixed colour. */
export function MonthlyLines({ data, series, label, height = 260 }: {
  data: ({ month: string } & Record<string, string>)[]; series: { key: string; name: string }[]; label: string; height?: number
}) {
  const rows = data.map((d) => ({ month: d.month, raw: d, ...Object.fromEntries(series.map((s) => [s.key, plot(d[s.key])])) }))
  return (
    <>
      <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
        {series.map((s, i) => <li key={s.key} className="flex items-center gap-2"><span className="h-0.5 w-4 rounded" style={{ background: SERIES[i] }} aria-hidden />{s.name}</li>)}
      </ul>
      <Frame label={`${label}. ${series.map((s) => `${s.name}: ${data.map((d) => `${d.month} ${formatInr(d[s.key])}`).join(', ')}`).join('. ')}`} height={height}>
        <LineChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} accessibilityLayer={false}>
          <CartesianGrid vertical={false} stroke="var(--color-line)" />
          <XAxis dataKey="month" {...plain} minTickGap={12} />
          <YAxis {...plain} width={48} tickFormatter={axisInr} />
          <ReferenceLine y={0} stroke="var(--color-slate)" />
          <Tooltip content={({ payload }) => (payload?.[0] ? (
            <Tip title={payload[0].payload.month} rows={series.map((s, i) => ({ label: s.name, value: formatInr(payload[0]!.payload.raw[s.key]), colour: SERIES[i] }))} />
          ) : null)} />
          {series.map((s, i) => <Line key={s.key} dataKey={s.key} name={s.name} stroke={SERIES[i]} strokeWidth={2} strokeLinecap="round" dot={false} activeDot={{ r: 4, stroke: '#fff', strokeWidth: 2 }} isAnimationActive={false} />)}
        </LineChart>
      </Frame>
    </>
  )
}

/** Amounts above or below zero: green keeps the buffer, red falls short of it. */
export function SurplusBars({ data, label, height = 260, zeroLabel = 'Required buffer', valueLabel = 'Cash position' }: { data: { name: string; amount: string }[]; label: string; height?: number; zeroLabel?: string; valueLabel?: string }) {
  const rows = data.map((d) => ({ ...d, value: plot(d.amount), text: formatInr(d.amount, { sign: true }) }))
  return (
    <Frame label={`${label}: ${rows.map((r) => `${r.name} ${r.text}`).join(', ')}`} height={height}>
      <BarChart data={rows} margin={{ top: 4, right: 8, left: 0, bottom: 0 }} accessibilityLayer={false}>
        <CartesianGrid vertical={false} stroke="var(--color-line)" />
        <XAxis dataKey="name" {...plain} />
        <YAxis {...plain} width={56} tickFormatter={axisInr} padding={{ top: 20, bottom: 20 }} />
        <Tooltip cursor={{ fill: 'var(--color-canvas)' }} content={({ payload }) => (payload?.[0] ? <Tip title={payload[0].payload.name} rows={[{ label: valueLabel, value: payload[0].payload.text }]} /> : null)} />
        <ReferenceLine y={0} stroke="var(--color-navy)" label={{ value: zeroLabel, position: 'insideBottomRight', fontSize: 11, fill: 'var(--color-muted)' }} />
        <Bar dataKey="value" maxBarSize={48} radius={[4, 4, 0, 0]} isAnimationActive={false}>
          {rows.map((r) => <Cell key={r.name} fill={r.value < 0 ? 'var(--color-risk)' : SERIES[0]} />)}
          <LabelList dataKey="text" position="top" style={{ fontSize: 13, fontWeight: 600, fill: 'var(--color-ink)' }} />
        </Bar>
      </BarChart>
    </Frame>
  )
}

/** Two values per group, such as now and simulated. The first is neutral, so the second stands out. */
export function PairedBars({ data, names, label, height = 300, sign = true }: { data: { name: string; a: Money; b: Money }[]; names: [string, string]; label: string; height?: number; /** Mark gains with a plus. */ sign?: boolean }) {
  const rows = data.map((d) => ({ ...d, va: d.a == null ? null : plot(d.a), vb: d.b == null ? null : plot(d.b), ta: formatInr(d.a, { sign }), tb: formatInr(d.b, { sign }) }))
  const colours = [NEUTRAL, SERIES[0]!]
  const text = { fontSize: 11, fontWeight: 600, fill: 'var(--color-ink)' }
  return (
    <>
      <ul className="mb-3 flex gap-5 text-sm text-muted">{names.map((n, i) => <li key={n} className="flex items-center gap-2"><span className="size-2.5 rounded-sm" style={{ background: colours[i] }} aria-hidden />{n}</li>)}</ul>
      <Frame label={`${label}: ${rows.map((r) => `${r.name} ${r.ta} and ${r.tb}`).join(', ')}`} height={height}>
        <BarChart data={rows} barGap={12} margin={{ top: 4, right: 8, left: 0, bottom: 0 }} accessibilityLayer={false}>
          <CartesianGrid vertical={false} stroke="var(--color-line)" />
          <XAxis dataKey="name" {...plain} />
          <YAxis {...plain} width={56} tickFormatter={axisInr} padding={{ top: 20, bottom: 20 }} />
          <Tooltip cursor={{ fill: 'var(--color-canvas)' }} content={({ payload }) => (payload?.[0] ? <Tip title={payload[0].payload.name} rows={[{ label: names[0], value: payload[0].payload.ta, colour: colours[0] }, { label: names[1], value: payload[0].payload.tb, colour: colours[1] }]} /> : null)} />
          <ReferenceLine y={0} stroke="var(--color-navy)" />
          <Bar dataKey="va" fill={colours[0]} maxBarSize={40} radius={[4, 4, 0, 0]} isAnimationActive={false}><LabelList dataKey="ta" position="top" style={text} className="max-sm:hidden" /></Bar>
          <Bar dataKey="vb" fill={colours[1]} maxBarSize={40} radius={[4, 4, 0, 0]} isAnimationActive={false}><LabelList dataKey="tb" position="top" style={text} className="max-sm:hidden" /></Bar>
        </BarChart>
      </Frame>
    </>
  )
}

/** Horizontal amounts on one shared scale. The bar is geometry only; the figure shown is the backend's. */
export function AmountBars({ rows }: { rows: { label: string; amount: Money; tone?: 'main' | 'muted' | 'risk' | 'caution'; testId?: string }[] }) {
  const scale = Math.max(1, ...rows.map((r) => Math.abs(plot(r.amount))))
  const fill = { main: 'bg-series-1', muted: 'bg-[#8b98a7]', risk: 'bg-risk', caution: 'bg-amber' }
  return (
    <ul className="space-y-4">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="mb-1.5 flex justify-between gap-4 text-sm">
            <span className="text-muted">{r.label}</span>
            <span data-testid={r.testId} className="num font-semibold text-navy">{formatInr(r.amount)}</span>
          </div>
          <div className="h-2.5 rounded-full bg-canvas">
            <div className={cx('h-full rounded-r-md', fill[r.tone ?? 'main'])} style={{ width: `${(Math.abs(plot(r.amount)) / scale) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}
