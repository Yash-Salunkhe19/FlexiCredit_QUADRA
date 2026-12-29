import { useMemo } from 'react'
import { Route, Routes } from 'react-router'
import { createClient } from '@/api/client'
import { ApiContext } from '@/api/hooks'
import { EmptyState } from '@/components/ui'
import { LenderLayout } from './LenderLayout'
import { Affordability } from './pages/Affordability'
import { ApplicantProfile } from './pages/ApplicantProfile'
import { Applicants } from './pages/Applicants'
import { ChooseApplicant } from './pages/ChooseApplicant'
import { DigitalTwin } from './pages/DigitalTwin'
import { Explainability } from './pages/Explainability'
import { FairnessLab } from './pages/FairnessLab'
import { IncomeIntelligence } from './pages/IncomeIntelligence'
import { Overview } from './pages/Overview'
import { PaymentReview, PaymentReviewDetail } from './pages/PaymentReview'
import { RepaymentPlanner } from './pages/RepaymentPlanner'
import { StressTesting } from './pages/StressTesting'

const PER_APPLICANT = {
  income: <IncomeIntelligence />,
  affordability: <Affordability />,
  stress: <StressTesting />,
  twin: <DigitalTwin />,
  repayment: <RepaymentPlanner />,
  explainability: <Explainability />,
}

export default function LenderApp() {
  const api = useMemo(() => createClient({ role: 'lender' }), [])
  return (
    <ApiContext value={api}>
      <Routes>
        <Route element={<LenderLayout />}>
          <Route index element={<Overview />} />
          <Route path="applicants" element={<Applicants />} />
          <Route path="applicants/:id" element={<ApplicantProfile />} />
          {Object.entries(PER_APPLICANT).map(([section, page]) => (
            <Route key={section} path={section}>
              <Route index element={<ChooseApplicant section={section} />} />
              <Route path=":id" element={page} />
            </Route>
          ))}
          <Route path="payments" element={<PaymentReview />} />
          <Route path="payments/:repaymentId" element={<PaymentReviewDetail />} />
          <Route path="fairness" element={<FairnessLab />} />
          <Route path="*" element={<EmptyState title="Page not found">Choose a section from the menu.</EmptyState>} />
        </Route>
      </Routes>
    </ApiContext>
  )
}
