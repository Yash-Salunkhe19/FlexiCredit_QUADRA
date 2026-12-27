import { useQueryClient } from '@tanstack/react-query'
import { ArrowRight, KeyRound } from 'lucide-react'
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import { checkPasscode, toApiError, wake } from './api/client'
import { BrandLogo, Button, Notice } from './components/ui'
import { access, useAccess } from './lib/access'

function AccessScreen({ refused }: { refused: boolean }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState(refused ? 'That passcode is no longer accepted. Enter the current one.' : '')
  const [busy, setBusy] = useState(false)
  const [slow, setSlow] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const queries = useQueryClient()
  useEffect(() => {
    document.title = 'Demo access · FlexiCredit'
    queries.clear() // nothing fetched with an earlier passcode stays behind
    // Free hosting sleeps when unused, so start it while the visitor is typing.
    const timer = setTimeout(() => setSlow(true), 3000)
    const ready = () => { clearTimeout(timer); setSlow(false) }
    wake().then(ready, ready)
    return () => clearTimeout(timer)
  }, [queries])

  async function open(event: FormEvent) {
    event.preventDefault()
    const typed = code.trim()
    setError('')
    if (!typed) setError('Enter the demo passcode.')
    else {
      setBusy(true)
      try {
        await checkPasscode(typed)
        return access.accept(typed)
      } catch (e) {
        const problem = toApiError(e)
        setError(problem.code === 'access_denied' ? 'That passcode is not correct.'
          : problem.code === 'offline' ? 'The demo service did not answer. It may still be starting: try again in a minute.' : problem.message)
      }
      setBusy(false)
    }
    input.current?.focus()
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="bg-navy px-6 pb-36 pt-6 text-white sm:px-10">
        <div className="mx-auto max-w-5xl">
          <BrandLogo light />
          <h1 className="mt-14 max-w-2xl text-balance text-3xl font-semibold tracking-tight text-white sm:text-4xl">Welcome to the FlexiCredit demo</h1>
          <p className="mt-3 max-w-xl text-white/80">Enter the passcode you were given by Team QUADRA to open both applications.</p>
        </div>
      </header>
      <main className="-mt-24 px-6 sm:px-10">
        <section className="card mx-auto w-full max-w-md p-6 shadow-sm" aria-labelledby="access-title">
          <span className="grid size-11 place-items-center rounded-xl bg-mint text-teal"><KeyRound className="size-5" aria-hidden /></span>
          <h2 id="access-title" className="mt-4 text-xl font-semibold">Demo access</h2>
          <form onSubmit={open} className="mt-5" noValidate>
            <label htmlFor="passcode" className="text-sm font-medium text-navy">Demo passcode</label>
            <input id="passcode" ref={input} type="password" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" spellCheck={false}
              aria-invalid={!!error} aria-describedby={error ? 'passcode-error' : undefined}
              className="mt-1.5 min-h-11 w-full rounded-xl border border-line px-3" />
            {error && <p id="passcode-error" role="alert" className="mt-2 text-sm text-risk-ink">{error}</p>}
            <Button type="submit" busy={busy} className="mt-4 min-h-11 w-full">Continue {!busy && <ArrowRight className="size-4" aria-hidden />}</Button>
          </form>
          <div role="status" className="mt-4 empty:mt-0">
            {slow && <Notice tone="neutral" title="Starting the demo service">It sleeps when nobody is using it. Waking it can take about a minute.</Notice>}
          </div>
        </section>
      </main>
      <footer className="mx-auto mt-8 max-w-xl px-6 pb-10 text-center text-sm text-muted sm:px-10">
        Everything inside is synthetic. This shared passcode is not a personal sign-in, so do not enter real financial or personal details.
      </footer>
    </div>
  )
}

/** Shows the demo-access screen instead of the page asked for, which opens once the backend has accepted the passcode. */
export function AccessGate({ children }: { children: ReactNode }) {
  const state = useAccess()
  return state === 'open' ? children : <AccessScreen key={state} refused={state === 'refused'} />
}
