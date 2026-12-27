import { ArrowRight, Building2, LogOut, Smartphone } from 'lucide-react'
import { type FormEvent, useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { createClient, toApiError } from './api/client'
import type { Worker } from './api/types'
import { BrandLogo, Button } from './components/ui'
import { access } from './lib/access'
import { session } from './lib/session'

const DEFAULT_WORKER: string = import.meta.env.VITE_DEMO_WORKER_ID ?? 'ravi'

export function Entry() {
  const navigate = useNavigate()
  const [workerId, setWorkerId] = useState(DEFAULT_WORKER)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    document.title = 'FlexiCredit'
    // Fetch both apps while the person is choosing, so either opens at once. If this fails, opening one tries again.
    for (const app of [() => import('./worker/WorkerApp'), () => import('./lender/LenderApp')]) app().catch(() => {})
  }, [])

  async function openWorker(event: FormEvent) {
    event.preventDefault()
    const id = workerId.trim().toLowerCase()
    if (!/^[a-z0-9_-]{1,64}$/.test(id)) return setError('Enter a demo profile ID, such as ravi.')
    setBusy(true)
    setError('')
    try {
      const worker = await createClient({ role: 'worker', workerId: id }).get<Worker>(`/workers/${id}`)
      session.setWorkerId(worker.id)
      session.setLanguage(worker.preferred_language)
      navigate('/worker')
    } catch (e) {
      const problem = toApiError(e)
      setError(problem.status === 404 ? `There is no demo profile called "${id}".` : problem.message)
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="bg-navy px-6 pb-36 pt-6 text-white sm:px-10">
        <div className="mx-auto max-w-5xl">
          <div className="flex items-center justify-between gap-4">
            <BrandLogo light />
            {access.passcode() && <button type="button" onClick={access.leave} className="-my-1.5 flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-medium text-white hover:bg-white/10"><LogOut className="size-4" aria-hidden />Leave demo</button>}
          </div>
          <h1 className="mt-14 max-w-2xl text-balance text-3xl font-semibold tracking-tight text-white sm:text-4xl">Credit that adapts to how people earn.</h1>
          <p className="mt-3 max-w-xl text-white/80">
            One financial intelligence engine, two views: what a worker can realistically afford, and what they can sustainably repay.
          </p>
        </div>
      </header>
      <main className="-mt-24 px-6 sm:px-10">
        <div className="mx-auto grid w-full max-w-5xl gap-5 md:grid-cols-2">
        <section className="card flex flex-col p-6 shadow-sm" aria-labelledby="worker-title">
          <span className="grid size-11 place-items-center rounded-xl bg-mint text-teal"><Smartphone className="size-5" aria-hidden /></span>
          <h2 id="worker-title" className="mt-4 text-xl font-semibold">Gig Worker Application</h2>
          <p className="mt-1 text-muted">For people who earn differently.</p>
          <form onSubmit={openWorker} className="mt-auto pt-6" noValidate>
            <label htmlFor="worker-id" className="text-sm font-medium text-navy">Demo profile</label>
            <div className="mt-1.5 flex gap-2">
              <input id="worker-id" value={workerId} onChange={(e) => setWorkerId(e.target.value)} autoComplete="off" spellCheck={false}
                aria-invalid={!!error} aria-describedby={error ? 'worker-error' : undefined}
                className="min-h-11 w-full min-w-0 rounded-xl border border-line px-3" />
              <Button type="submit" busy={busy} className="min-h-11 whitespace-nowrap">Open app {!busy && <ArrowRight className="size-4" aria-hidden />}</Button>
            </div>
            {error && <p id="worker-error" role="alert" className="mt-2 text-sm text-risk-ink">{error}</p>}
          </form>
        </section>
        <section className="card flex flex-col p-6 shadow-sm" aria-labelledby="lender-title">
          <span className="grid size-11 place-items-center rounded-xl bg-mint text-teal"><Building2 className="size-5" aria-hidden /></span>
          <h2 id="lender-title" className="mt-4 text-xl font-semibold">Lender Dashboard</h2>
          <p className="mt-1 text-muted">Financial intelligence for responsible lending.</p>
          <div className="mt-auto pt-6">
            <Button className="min-h-11 w-full" onClick={() => navigate('/lender')}>Open dashboard <ArrowRight className="size-4" aria-hidden /></Button>
          </div>
        </section>
        </div>
      </main>
      <footer className="mx-auto mt-8 max-w-5xl px-6 pb-10 text-center text-sm text-muted sm:px-10">
        Prototype with synthetic people and data. Choosing a view is not a sign-in, and FlexiCredit never approves or rejects a loan.
      </footer>
    </div>
  )
}
