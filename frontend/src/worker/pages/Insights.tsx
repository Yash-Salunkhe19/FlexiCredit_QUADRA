import { Lightbulb } from 'lucide-react'
import { useState } from 'react'
import { toApiError } from '@/api/client'
import { useAlerts, useRecommendations, useResilience } from '@/api/hooks'
import type { Alert, Resilience } from '@/api/types'
import { ResilienceGauge } from '@/components/ResilienceGauge'
import { formatMonth, plot } from '@/lib/format'
import { useI18n } from '../i18n'
import { AlertItem, Explained, Go, Loaded, Panel, Pills, Title, useMe, word } from '../parts'

const RISKS = ['risk_scenario_new_emi', 'risk_scenario_existing', 'risk_low_savings', 'risk_volatile_income', 'risk_dependency', 'risk_payout_gaps', 'risk_short_history', 'risk_data_quality']

/** Only an action that exists: the backend's own suggestion about savings, or the screen that shows more. */
function NextStep({ alert }: { alert: Alert }) {
  const me = useMe()
  const { t, language } = useI18n()
  const savings = useRecommendations(me.id, language).data?.recommendations.find((r) => r.code === 'rec_build_savings')
  if (!alert.is_current) return null
  if (alert.rule === 'low_savings') return savings ? <p className="mt-2 rounded-xl bg-mint px-3 py-2 text-sm leading-relaxed text-teal"><span className="font-semibold">{t.insights.next}:</span> {savings.text}</p> : null
  if (alert.rule === 'income_drop') return <div className="mt-2"><Go quiet to="/worker/simulator?less=20">{t.insights.trySlow}</Go></div>
  if (alert.rule === 'payout_gap') return <div className="mt-2"><Go quiet to="/worker/income">{t.insights.seeIncome}</Go></div>
  return null
}

function AlertsPanel() {
  const me = useMe()
  const { t, language, locale } = useI18n()
  const [span, setSpan] = useState<'now' | 'all'>('now')
  const query = useAlerts(me.id, language, span === 'all')
  return (
    <Panel title={t.insights.alerts}>
      <div className="mb-5 rounded-full bg-canvas"><Pills fill legend={t.insights.alerts} name="span" value={span} onChange={setSpan} options={[{ value: 'now', label: t.insights.now }, { value: 'all', label: t.insights.all }]} /></div>
      <Loaded query={query}>
        {({ alerts }) => alerts.length ? (
          <ul aria-label={t.insights.alerts} className="space-y-6">
            {alerts.map((a, i) => (
              <AlertItem key={i} alert={a}>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{!a.is_current && <span className="font-medium">{t.insights.past}{a.on && `, ${formatMonth(a.on, locale)}`}. </span>}{(t.insights.why as Record<string, string>)[a.rule]}</p>
                <NextStep alert={a} />
              </AlertItem>
            ))}
          </ul>
        ) : <p className="py-2 leading-relaxed text-muted">{span === 'now' ? t.insights.noneNow : t.insights.none}</p>}
      </Loaded>
      <p className="mt-5 border-t border-line pt-3 text-sm text-muted">{t.insights.alertsNote}</p>
    </Panel>
  )
}

function Suggestions() {
  const me = useMe()
  const { t, language } = useI18n()
  const query = useRecommendations(me.id, language)
  return (
    <Panel title={t.insights.recommendations}>
      {query.isError && toApiError(query.error).status === 404 ? <p className="text-muted">{t.insights.notAssessed}</p> : (
        <Loaded query={query}>
          {({ recommendations }) => (
            <ul aria-label={t.insights.recommendations} className="space-y-3">
              {recommendations.map((r) => <li key={r.code} className="flex gap-3 leading-relaxed"><Lightbulb className="mt-1 size-4 shrink-0 text-teal" aria-hidden />{r.text}</li>)}
            </ul>
          )}
        </Loaded>
      )}
      <div className="mt-5"><Go to="/worker/planner">{t.readiness.compare}</Go></div>
    </Panel>
  )
}

function Cushion({ r }: { r: Resilience }) {
  const { t } = useI18n()
  if (r.score == null) return <p className="leading-relaxed text-muted">{t.insights.noResilience}</p>
  return (
    <>
      <ResilienceGauge data={r} levelLabel={word(t.levels, r.level ?? 'no_data')} outOf={t.insights.outOf} />
      {r.savings_cover_months && <p className="mt-4 text-center">{t.insights.cover(r.savings_cover_months)}</p>}
      <ul className="mt-5 space-y-5">
        {r.factors.map((f) => (
          <li key={f.name}>
            <p className="flex items-baseline justify-between gap-3"><span className="font-medium text-navy">{word(t.insights.factors, f.name)}</span><span className="num shrink-0 text-sm text-muted">{t.insights.points(f.points, f.maximum_points)}</span></p>
            <div className="mt-1.5 h-2 rounded-full bg-canvas" aria-hidden><div className="h-full rounded-full bg-series-1" style={{ width: `${(plot(f.points) / plot(f.maximum_points)) * 100}%` }} /></div>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">{(t.insights.factorHow as Record<string, string>)[f.name]}</p>
          </li>
        ))}
      </ul>
    </>
  )
}

export function Insights() {
  const me = useMe()
  const { t } = useI18n()
  const resilience = useResilience(me.id)
  return (
    <>
      <Title subtitle={t.insights.subtitle}>{t.insights.title}</Title>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="space-y-5">
          <AlertsPanel />
          <Suggestions />
        </div>
        <div className="space-y-5">
          <Panel title={t.insights.resilience} subtitle={t.insights.resilienceHint}>
            <Loaded query={resilience}>{(r) => <Cushion r={r} />}</Loaded>
            <p className="mt-5 border-t border-line pt-3 text-sm text-muted">{t.insights.resilienceNote}</p>
          </Panel>
          <Explained caution title={t.insights.risks} codes={RISKS} />
        </div>
      </div>
    </>
  )
}
