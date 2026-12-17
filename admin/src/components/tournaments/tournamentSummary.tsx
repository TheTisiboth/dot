import { CircleCheck, CircleQuestionMark, CircleX, TriangleAlert } from 'lucide-react'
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

/** Until the team has applied: by when, and who does it. After: who did. */
function Application({ tournament }: { tournament: Tournament }) {
  const { status, details: { applyBy, applicant } } = tournament
  if (status !== 'notApplied' || isPast(tournament)) return applicant && <p>{`Application: ${applicant}`}</p>
  const near = applyBy !== null && daysUntil(applyBy) <= DEADLINE_NEAR_DAYS
  return (
    <p className={near ? 'flex items-center gap-1 font-medium text-red-700' : undefined}>
      {near && <TriangleAlert aria-hidden className="size-4 shrink-0" />}
      {`${applyBy === null ? 'Deadline not announced' : deadlineText(applyBy)} · ${applicant === null ? 'nobody applies yet' : `${applicant} applies`}`}
    </p>
  )
}

const COUNTS = {
  in: { icon: CircleCheck, label: 'joining', color: 'text-green-800' },
  maybe: { icon: CircleQuestionMark, label: 'maybe', color: 'text-amber-700' },
  out: { icon: CircleX, label: 'can\'t join', color: 'text-muted-foreground' }
}

/** An icon and a number, its meaning as the tooltip and for screen readers. */
export function Count({ availability, count }: { availability: keyof typeof COUNTS; count: number }) {
  const { icon: Icon, label, color } = COUNTS[availability]
  const meaning = `${count} ${label}`
  return (
    // The end: the tooltip grows to the left, never past a phone's right edge
    <span role="img" aria-label={meaning} className="group relative ml-1 inline-flex items-center justify-end gap-1 align-bottom">
      <Icon aria-hidden className={`size-4 ${color}`} />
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

/** When, where, how it is played, the application and how many can play. */
export function TournamentSummary({ tournament }: { tournament: Tournament }) {
  const { details: { startDate, endDate, location, division, format, surface, level }, headcount } = tournament
  const played = [division && DIVISION_LABELS[division], format && FORMAT_LABELS[format], surface && SURFACE_LABELS[surface], level && LEVEL_LABELS[level]].filter(Boolean)
  return (
    <>
      <p>{`${formatDays(startDate, endDate)} · ${location}`}</p>
      {played.length > 0 && <p className="text-muted-foreground">{played.join(' · ')}</p>}
      <Application tournament={tournament} />
      <ul className="flex flex-wrap gap-x-5">
        <li><MatchingCounts matching="fmp" headcount={headcount} /></li>
        <li><MatchingCounts matching="mmp" headcount={headcount} /></li>
        {headcount.out > 0 && <li><Count availability="out" count={headcount.out} /></li>}
      </ul>
    </>
  )
}
