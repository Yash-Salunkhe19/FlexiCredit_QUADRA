import type { Category } from '@/api/types'

/** Fixed order, so each category keeps its chart colour everywhere. */
export const CATEGORIES: { value: Category; label: string }[] = [
  { value: 'delivery_partner', label: 'Delivery partner' },
  { value: 'cab_driver', label: 'Cab driver' },
  { value: 'freelancer', label: 'Freelancer' },
  { value: 'daily_wage_earner', label: 'Daily-wage earner' },
]
