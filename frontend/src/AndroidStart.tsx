import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { createClient } from './api/client'
import type { Worker } from './api/types'
import { BrandLogo, ErrorState, LoadingState } from './components/ui'
import { session } from './lib/session'

const WORKER_ID: string = import.meta.env.VITE_DEMO_WORKER_ID ?? 'ravi'

/**
 * The first screen of the Android app, in place of the website's entry screen. It is shown once the access gate has
 * accepted the passcode, prepares the demo worker as the entry screen does, and opens the Worker App.
 */
export function AndroidStart() {
  const navigate = useNavigate()
  const [error, setError] = useState<unknown>(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    document.title = 'FlexiCredit'
    const stop = new AbortController()
    createClient({ role: 'worker', workerId: WORKER_ID }).get<Worker>(`/workers/${WORKER_ID}`, undefined, stop.signal).then(
      (worker) => {
        if (stop.signal.aborted) return
        session.setWorkerId(worker.id)
        session.setLanguage(worker.preferred_language)
        navigate('/worker', { replace: true })
      },
      (e) => { if (!stop.signal.aborted) setError(e) },
    )
    return () => stop.abort()
  }, [attempt, navigate])

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6">
      <h1><BrandLogo /></h1>
      {error
        ? <ErrorState error={error} title="The app could not be opened" onRetry={() => { setError(null); setAttempt((n) => n + 1) }} />
        : <LoadingState label="Opening your app" />}
    </main>
  )
}
