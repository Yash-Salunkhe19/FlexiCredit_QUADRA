import { Capacitor } from '@capacitor/core'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy, Suspense, useState } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router'
import { AccessGate } from './AccessGate'
import { AndroidStart } from './AndroidStart'
import { ApiError } from './api/client'
import { EmptyState, LoadingState } from './components/ui'
import { Entry } from './Entry'

const LenderApp = lazy(() => import('./lender/LenderApp'))
const WorkerApp = lazy(() => import('./worker/WorkerApp'))

export const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        // Retry only when the service was unreachable or failed; a 4xx answer will not change.
        retry: (count, error) => count < 1 && !(error instanceof ApiError && error.status && error.status < 500),
      },
    },
  })

export function App() {
  const [queryClient] = useState(createQueryClient)
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AccessGate>
        <Suspense fallback={<LoadingState />}>
          <Routes>
            <Route path="/" element={Capacitor.isNativePlatform() ? <AndroidStart /> : <Entry />} />
            <Route path="/lender/*" element={<LenderApp />} />
            <Route path="/worker/*" element={<WorkerApp />} />
            <Route path="*" element={<EmptyState title="Page not found" action={<a className="text-sm font-medium text-teal underline" href="/">Back to the start</a>} />} />
          </Routes>
        </Suspense>
        </AccessGate>
      </BrowserRouter>
    </QueryClientProvider>
  )
}
