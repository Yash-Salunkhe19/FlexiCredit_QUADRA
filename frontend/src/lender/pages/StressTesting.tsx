import { type FormEvent, useState } from 'react'
import { useParams } from 'react-router'
import { useAffordability, useStress, useStressRun } from '@/api/hooks'
import type { Affordability, ScenarioName, Stress, StressRequest } from '@/api/types'
import { ChartCard, SurplusBars } from '@/components/charts'
import { AmountField } from '@/components/fields'
import { ScenarioCard } from '@/components/ScenarioCard'
import { Button, Card, ErrorState, Loaded, Notice, StatusBadge } from '@/components/ui'
import { formatInr, humanise, isNegative, toInput } from '@/lib/format'
import { useReveal } from '@/lib/reveal'
import { describe, SCENARIO } from '@/lib/status'
import { amountError, noErrors } from '@/lib/validate'
import { ApplicantHeader } from '../ApplicantHeader'

type Inputs = Record<ScenarioName | 'emi', string>

/** The standard scenarios are the starting values; what is typed goes to the backend, which recalculates. */
function StressWorkbench({ id, a, standard }: { id: string; a: Affordability; standard: Stress }) {
  const initial = { emi: toInput(standard.proposed_emi), ...Object.fromEntries(standard.scenarios.map((s) => [s.name, toInput(s.monthly_income)])) } as Inputs
  const [inputs, setInputs] = useState(initial)
  const [errors, setErrors] = useState<Partial<Inputs>>({})
  const [request, setRequest] = useState<(Partial<StressRequest> & { worker_id: string }) | null>(null)
  const run = useStressRun(request)
  const { ref, reveal } = useReveal()
  const custom = request ? run.data : undefined
  const shown = custom ?? standard
  const failed = !!request && run.isError
  const set = (key: keyof Inputs) => (value: string) => setInputs((v) => ({ ...v, [key]: value }))

  function submit(e: FormEvent) {
    e.preventDefault()
    const found = { emi: amountError(inputs.emi), normal: amountError(inputs.normal, { zero: true }), lean: amountError(inputs.lean, { zero: true }), severe: amountError(inputs.severe, { zero: true }) }
    setErrors(found)
    if (!noErrors(found)) return
    const { emi, ...incomes } = inputs
    setRequest({ worker_id: id, proposed_emi: emi, scenario_incomes: incomes })
    reveal()
  }
  function reset() {
    setInputs(initial)
    setErrors({})
    setRequest(null)
  }

  return (
    <>
      <div ref={ref} className="grid scroll-mt-20 gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        {failed ? <Card title="Your scenario"><ErrorState error={run.error} onRetry={() => run.refetch()} /></Card> : <ChartCard title="Cash above or below the buffer" subtitle={custom ? 'Your scenario. Nothing is saved.' : 'Standard scenarios'} rows={shown.scenarios} columns={[
          { header: 'Scenario', cell: (s) => humanise(s.name) }, { header: 'Income', align: 'right', cell: (s) => formatInr(s.monthly_income) },
          { header: 'Cash above buffer', align: 'right', cell: (s) => formatInr(s.cash_above_buffer, { sign: true }) },
          { header: 'Result', wide: true, cell: (s) => { const d = describe(SCENARIO, s.status); return <StatusBadge tone={d.tone}>{d.label}</StatusBadge> } },
        ]}>
          <SurplusBars height={320} label="Cash above or below the required buffer" data={shown.scenarios.map((s) => ({ name: humanise(s.name), amount: s.cash_above_buffer }))} />
        </ChartCard>}
        <Card title="Try other conditions" subtitle="Change the income or EMI, then run the test">
          <form onSubmit={submit} noValidate className="space-y-4">
            <AmountField label="Normal month income (₹)" value={inputs.normal} onChange={set('normal')} error={errors.normal} />
            <AmountField label="Lean month income (₹)" value={inputs.lean} onChange={set('lean')} error={errors.lean} />
            <AmountField label="Severe month income (₹)" value={inputs.severe} onChange={set('severe')} error={errors.severe} />
            <AmountField label="Proposed EMI (₹)" value={inputs.emi} onChange={set('emi')} error={errors.emi} />
            <div className="flex gap-2">
              <Button type="submit" busy={run.isFetching} className="flex-1">Run stress test</Button>
              <Button variant="secondary" onClick={reset}>Reset</Button>
            </div>
          </form>
        </Card>
      </div>
      {!failed && (
        <>
          <Notice tone={shown.scenarios.some((s) => isNegative(s.cash_above_buffer)) ? 'caution' : 'good'}>{shown.explanation}</Notice>
          <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {shown.scenarios.map((s) => <ScenarioCard key={s.name} s={s} a={a} proposedEmi={shown.proposed_emi} standard={custom ? standard.scenarios.find((x) => x.name === s.name) : undefined} />)}
          </div>
        </>
      )}
    </>
  )
}

export function StressTesting() {
  const id = useParams().id!
  const stress = useStress(id)
  const affordability = useAffordability(id)
  return (
    <>
      <ApplicantHeader id={id} title="Stress Testing" />
      <Loaded query={stress}>
        {(standard) => standard.scenarios.length === 0 ? <Notice tone="neutral" title="No stress test yet">{standard.explanation}</Notice> : (
          <Loaded query={affordability}>{(a) => <StressWorkbench key={id} id={id} a={a} standard={standard} />}</Loaded>
        )}
      </Loaded>
    </>
  )
}
