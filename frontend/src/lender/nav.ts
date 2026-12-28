import { Activity, Banknote, CalendarClock, ChartNoAxesCombined, FileText, FlaskConical, LayoutDashboard, type LucideIcon, ReceiptIndianRupee, Scale, Users } from 'lucide-react'

export type NavItem = { section: string; label: string; icon: LucideIcon; perApplicant?: boolean }

export const NAV: NavItem[] = [
  { section: '', label: 'Overview', icon: LayoutDashboard },
  { section: 'applicants', label: 'Applicants', icon: Users },
  { section: 'income', label: 'Income Intelligence', icon: ChartNoAxesCombined, perApplicant: true },
  { section: 'affordability', label: 'Affordability Assessment', icon: Banknote, perApplicant: true },
  { section: 'stress', label: 'Stress Testing', icon: Activity, perApplicant: true },
  { section: 'twin', label: 'Financial Digital Twin', icon: FlaskConical, perApplicant: true },
  { section: 'repayment', label: 'Repayment Planner', icon: CalendarClock, perApplicant: true },
  { section: 'explainability', label: 'Explainability', icon: FileText, perApplicant: true },
  { section: 'payments', label: 'Payment Review', icon: ReceiptIndianRupee },
  { section: 'fairness', label: 'Fairness Lab', icon: Scale },
]
