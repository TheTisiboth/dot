import { ChevronLeft, ChevronRight } from 'lucide-react'
import { ButtonLink } from '@/components/ui/actions/buttonLink'
import { SectionTitle } from '@/components/ui/layout/sectionTitle'
import { formatMonth } from '@/lib/format'
import { dayOfMonth, monthOf } from './month'

/** The month shown, and the way to those around it. */
export function MonthNavigation({ month }: { month: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <ButtonLink to="/calendar" search={{ month: monthOf(dayOfMonth(month, -1, 1)) }} aria-label="Previous month" variant="outline" size="icon" icon={ChevronLeft} />
      <ButtonLink to="/calendar" search={{ month: monthOf(dayOfMonth(month, 1, 1)) }} aria-label="Next month" variant="outline" size="icon" icon={ChevronRight} />
      <SectionTitle>{formatMonth(dayOfMonth(month, 0, 1))}</SectionTitle>
      {month !== monthOf(new Date()) && <ButtonLink to="/calendar" variant="outline" size="sm">This month</ButtonLink>}
    </div>
  )
}
