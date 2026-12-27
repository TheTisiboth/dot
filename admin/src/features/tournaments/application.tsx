import { CalendarClock, TriangleAlert, User } from 'lucide-react'
import { Fragment } from 'react'
import { ExternalLink } from '@/components/ui/actions/externalLink'
import { IconLine } from '@/components/ui/display/iconLine'
import { dayStart, daysUntil, formatDay } from '@/lib/format'
import { type Tournament } from './tournament'

// From here on, an application not sent yet stands out
const DEADLINE_NEAR_DAYS = 14

const deadlineText = (applyBy: string): string => {
  const days = daysUntil(applyBy)
  const day = formatDay(dayStart(applyBy))
  if (days < 0) return `The deadline was ${day}`
  if (days === 0) return 'Apply today'
  return `Apply by ${day} (${days === 1 ? 'tomorrow' : `in ${days} days`})`
}

/** By when to apply; `unknown` is said while it is not announced. */
export function Deadline({ applyBy, unknown }: { applyBy: string | null; unknown: string }) {
  if (applyBy === null) return <IconLine icon={CalendarClock}>{unknown}</IconLine>
  const near = daysUntil(applyBy) <= DEADLINE_NEAR_DAYS
  return <IconLine icon={near ? TriangleAlert : CalendarClock} className={near ? 'font-medium text-danger' : ''}>{deadlineText(applyBy)}</IconLine>
}

/** Their names, each opening their Telegram chat when they have a username. */
export function Applicants({ applicants, label = '' }: Pick<Tournament, 'applicants'> & { label?: string }) {
  return (
    <IconLine icon={User}>
      {label}
      {applicants.map(({ id, name, username }, index) => (
        <Fragment key={id}>
          {index > 0 && ', '}
          {username === null ? name : <ExternalLink href={`https://t.me/${username}`} title="Open their Telegram chat">{name}</ExternalLink>}
        </Fragment>
      ))}
    </IconLine>
  )
}
