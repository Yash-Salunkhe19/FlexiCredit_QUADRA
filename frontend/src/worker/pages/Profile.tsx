import { Capacitor } from '@capacitor/core'
import { FlaskConical } from 'lucide-react'
import { useCleaning, useIncome, useProfile } from '@/api/hooks'
import { Notice } from '@/components/ui'
import { formatDate, formatInr } from '@/lib/format'
import { LANGUAGES, useI18n } from '../i18n'
import { Go, Loaded, Pair, Panel, Title, useMe, word } from '../parts'

function About() {
  const me = useMe()
  const { t } = useI18n()
  const profile = useProfile(me.id)
  return (
    <Panel title={t.profile.about}>
      <Loaded query={profile}>
        {(p) => (
          <>
            <dl className="divide-y divide-line">
              <Pair label={t.profile.work} value={word(t.profile.categories, me.category)} testId="profile-work" />
              <Pair label={t.profile.city} value={me.city} />
              <Pair label={t.profile.safety} value={formatInr(me.liquidity_buffer)} testId="profile-safety" />
              <Pair label={t.profile.planned} value={formatInr(me.proposed_emi)} />
            </dl>
            <h3 className="mt-5 font-semibold text-navy">{t.profile.sources}</h3>
            <ul className="mt-2 flex flex-wrap gap-2">{p.income_sources.map((s) => <li key={s.id} className="rounded-full bg-mint px-3 py-1.5 text-sm font-medium text-teal">{s.name}</li>)}</ul>
            <h3 className="mt-5 font-semibold text-navy">{t.profile.loans}</h3>
            {p.obligations.some((o) => o.is_active) ? <dl>{p.obligations.filter((o) => o.is_active).map((o) => <Pair key={o.id} label={o.name} value={formatInr(o.monthly_amount)} />)}</dl> : <p className="mt-1 text-muted">{t.profile.noLoans}</p>}
          </>
        )}
      </Loaded>
    </Panel>
  )
}

function Records() {
  const me = useMe()
  const { t, locale } = useI18n()
  const cleaning = useCleaning(me.id)
  const months = useIncome(me.id).data?.months_observed
  const balance = useProfile(me.id).data?.latest_balance
  return (
    <Panel title={t.profile.data} subtitle={t.profile.dataHint}>
      <Loaded query={cleaning}>
        {({ data_quality: q }) => (
          <dl className="divide-y divide-line">
            <Pair label={t.profile.months} value={months ?? '—'} testId="profile-months" />
            <Pair label={t.profile.records} value={q.total_records} testId="profile-records" />
            <Pair label={t.profile.used} value={q.counted_records} testId="profile-used" />
            <Pair label={t.profile.quality} value={`${word(t.levels, q.rating)} (${q.usable_pct}%)`} testId="profile-quality" />
            <Pair label={t.profile.savingsDate} value={balance ? formatDate(balance.as_of, locale) : t.home.notRecorded} />
          </dl>
        )}
      </Loaded>
      <div className="mt-4"><Go quiet to="/worker/income">{t.profile.seeRecords}</Go></div>
    </Panel>
  )
}

function LanguagePanel() {
  const { t, language, setLanguage } = useI18n()
  return (
    <Panel title={t.profile.language} subtitle={t.profile.languageHint}>
      <fieldset className="space-y-2">
        <legend className="sr-only">{t.profile.language}</legend>
        {LANGUAGES.map((l) => (
          <label key={l.code} lang={l.code} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl border-2 px-4 font-medium text-navy ${l.code === language ? 'border-teal bg-mint' : 'border-line hover:bg-canvas'}`}>
            <input type="radio" name="language" checked={l.code === language} onChange={() => setLanguage(l.code)} className="size-4 accent-teal" />{l.name}
          </label>
        ))}
      </fieldset>
      <p className="mt-4 text-sm leading-relaxed text-muted">{t.profile.languageNote}</p>
    </Panel>
  )
}

export function Profile() {
  const me = useMe()
  const { t } = useI18n()
  return (
    <>
      <Title>{t.profile.title}</Title>
      <section className="flex items-center gap-4 rounded-3xl bg-navy p-5 text-white">
        <span className="grid size-16 shrink-0 place-items-center rounded-full bg-white/15 text-2xl font-semibold" aria-hidden>{[...me.name][0]}</span>
        <div className="min-w-0">
          <h2 className="text-xl font-semibold text-white">{me.name}</h2>
          <p className="text-white/80">{t.profile.id(me.id)}</p>
          {me.is_synthetic && <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-sm"><FlaskConical className="size-4" aria-hidden />{t.profile.synthetic}</p>}
        </div>
      </section>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="space-y-5"><About /><Records /></div>
        <div className="space-y-5">
          <LanguagePanel />
          <Panel title={t.repay.title}><p className="mb-3 leading-relaxed text-muted">{t.repay.homeText}</p><Go quiet to="/worker/repayments">{t.repay.open}</Go></Panel>
          <Panel title={t.profile.demoTitle}>
            <Notice tone="neutral">{t.profile.demoText}</Notice>
            <p className="mt-4 leading-relaxed">{t.profile.own}</p>
            {/* The Android app has one demo profile, so there is nothing to choose. */}
            {!Capacitor.isNativePlatform() && <div className="mt-4"><Go to="/">{t.profile.change}</Go></div>}
          </Panel>
        </div>
      </div>
    </>
  )
}
