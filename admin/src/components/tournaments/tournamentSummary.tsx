import { CalendarClock, CalendarDays, CircleCheck, CircleQuestionMark, CircleX, Disc3, type LucideIcon, MapPin, TriangleAlert, User } from 'lucide-react'
import { Fragment, type ReactNode } from 'react'
import { Tooltip } from '@/components/ui/tooltip'
import { APPLICATION_LABELS, DIVISION_LABELS, FORMAT_LABELS, LEVEL_LABELS, MATCHING_LABELS, SURFACE_LABELS, dayStart, daysUntil, formatDay, formatDays } from '@/format'
import { type ApiOutputs } from '@/orpc'

export type Tournament = ApiOutputs['tournaments'][number]

// From here on, an application not sent yet stands out
const DEADLINE_NEAR_DAYS = 14

const WAITING = 'bg-tram/50'
const LOST = 'bg-red-100 text-red-800'
const STATUS_COLORS: Record<Tournament['status'], string> = {
  notApplied: 'bg-muted', applied: WAITING, waitingList: WAITING, acceptedNotReplied: WAITING, acceptedNotConfirmed: WAITING,
  confirmed: 'bg-primary text-primary-foreground', notAccepted: LOST, cancelled: LOST
}

export const isPast = ({ details: { endDate } }: Tournament) => daysUntil(endDate) < 0

export function StatusBadge({ status }: { status: Tournament['status'] }) {
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_COLORS[status]}`}>{APPLICATION_LABELS[status]}</span>
}

const deadlineText = (applyBy: string): string => {
  const days = daysUntil(applyBy)
  const day = formatDay(dayStart(applyBy))
  if (days < 0) return `The deadline was ${day}`
  if (days === 0) return 'Apply today'
  return `Apply by ${day} (${days === 1 ? 'tomorrow' : `in ${days} days`})`
}

function Line({ icon: Icon, className = '', children }: { icon: LucideIcon; className?: string; children: ReactNode }) {
  return (
    <p className={`flex items-center gap-2 ${className}`}>
      <Icon aria-hidden className="size-4 shrink-0" />
      <span>{children}</span>
    </p>
  )
}

/** By when to apply, while the team still can. */
function Deadline({ tournament }: { tournament: Tournament }) {
  const { status, details: { applyBy } } = tournament
  if (status !== 'notApplied' || isPast(tournament)) return null
  if (applyBy === null) return <Line icon={CalendarClock}>Application deadline not announced yet</Line>
  const near = daysUntil(applyBy) <= DEADLINE_NEAR_DAYS
  return <Line icon={near ? TriangleAlert : CalendarClock} className={near ? 'font-medium text-red-700' : ''}>{deadlineText(applyBy)}</Line>
}

/** Their names, each opening their Telegram chat when they have a username. */
function Applicants({ applicants }: Pick<Tournament, 'applicants'>) {
  return (
    <Line icon={User}>
      {'In charge of applying: '}
      {applicants.map(({ id, name, username }, index) => (
        <Fragment key={id}>
          {index > 0 && ', '}
          {username === null ? name : <a href={`https://t.me/${username}`} target="_blank" rel="noreferrer" title="Open their Telegram chat" className="underline">{name}</a>}
        </Fragment>
      ))}
    </Line>
  )
}

const COUNTS = {
  in: { icon: CircleCheck, label: 'joining', color: 'text-green-800' },
  maybe: { icon: CircleQuestionMark, label: 'maybe', color: 'text-amber-700' },
  out: { icon: CircleX, label: 'can\'t join', color: 'text-muted-foreground' }
}

export function AvailabilityIcon({ availability }: { availability: keyof typeof COUNTS }) {
  const { icon: Icon, color } = COUNTS[availability]
  return <Icon aria-hidden className={`size-4 shrink-0 ${color}`} />
}

/** An icon and a number, its meaning as the tooltip and for screen readers. */
export function Count({ availability, count }: { availability: keyof typeof COUNTS; count: number }) {
  const meaning = `${count} ${COUNTS[availability].label}`
  return (
    // The end: the tooltip grows to the left, never past a phone's right edge
    <span role="img" aria-label={meaning} className="group relative ml-1 inline-flex items-center justify-end gap-1 align-bottom">
      <AvailabilityIcon availability={availability} />
      {count}
      <Tooltip>{meaning}</Tooltip>
    </span>
  )
}

/** How many join and may, of those who play as `matching`. */
export function MatchingCounts({ matching, headcount }: { matching: 'fmp' | 'mmp'; headcount: Tournament['headcount'] }) {
  const { in: joining, maybe } = headcount[matching]
  return (
    <>
      <strong>{MATCHING_LABELS[matching]}</strong>
      {' '}
      <Count availability="in" count={joining} />
      {' '}
      {maybe > 0 && <Count availability="maybe" count={maybe} />}
    </>
  )
}

/** How many can play, and cannot. */
export function Headcount({ headcount }: Pick<Tournament, 'headcount'>) {
  return (
    <ul className="flex flex-wrap gap-x-5">
      <li><MatchingCounts matching="fmp" headcount={headcount} /></li>
      <li><MatchingCounts matching="mmp" headcount={headcount} /></li>
      {headcount.out > 0 && <li><Count availability="out" count={headcount.out} /></li>}
    </ul>
  )
}

/** When, where, how it is played, and the application. */
export function TournamentSummary({ tournament }: { tournament: Tournament }) {
  const { details: { startDate, endDate, location, locationUrl, division, format, surface, level }, applicants } = tournament
  const played = [division && DIVISION_LABELS[division], format && FORMAT_LABELS[format], surface && SURFACE_LABELS[surface], level && LEVEL_LABELS[level]].filter(Boolean)
  return (
    <>
      <Line icon={CalendarDays} className="font-medium">{formatDays(startDate, endDate)}</Line>
      <Line icon={MapPin} className="font-medium">{locationUrl ? <a href={locationUrl} target="_blank" rel="noreferrer" title="Open the map" className="underline">{location}</a> : location}</Line>
      {played.length > 0 && <Line icon={Disc3}>{played.join(' · ')}</Line>}
      <Deadline tournament={tournament} />
      {applicants.length > 0 && <Applicants applicants={applicants} />}
    </>
  )
}
