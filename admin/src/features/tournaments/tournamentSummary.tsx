import { CalendarClock, CalendarDays, CircleCheck, CircleQuestionMark, CircleX, Disc3, MapPin, TriangleAlert, User } from 'lucide-react'
import { Fragment } from 'react'
import { IconLine } from '@/components/ui/iconLine'
import { Place } from '@/components/ui/place'
import { Pill } from '@/components/ui/pill'
import { Tooltip } from '@/components/ui/tooltip'
import { APPLICATION_LABELS, DIVISION_LABELS, FORMAT_LABELS, LEVEL_LABELS, MATCHING_LABELS, SURFACE_LABELS } from './labels'
import { counted, dayStart, daysUntil, formatDay, formatDays } from '@/lib/format'
import { type ApiOutputs } from '@/lib/orpc'

export type Tournament = ApiOutputs['tournaments'][number]
type Player = Tournament['players'][number]

// From here on, an application not sent yet stands out
const DEADLINE_NEAR_DAYS = 14

export const STATUS_TONES = {
  notApplied: 'neutral', applied: 'warning', waitingList: 'warning', acceptedNotReplied: 'warning', acceptedNotConfirmed: 'warning',
  confirmed: 'success', notAccepted: 'danger', cancelled: 'danger'
} as const satisfies Record<Tournament['status'], string>

export const isPast = ({ details: { endDate } }: Tournament) => daysUntil(endDate) < 0

export const myAnswer = ({ players }: Tournament) => players.find(({ mine }) => mine)?.availability

/** Whether the team still plays it, or may. */
const isStillOn = ({ status }: Tournament): boolean => status !== 'notAccepted' && status !== 'cancelled'

/** Whether it is played on `day`, and still on. */
export const isOn = (day: Date) => (tournament: Tournament): boolean => {
  const { startDate, endDate } = tournament.details
  return isStillOn(tournament) && dayStart(startDate) <= day && day <= dayStart(endDate)
}

/** No answer of mine yet, or a Maybe, for a tournament the team still plays. */
export const toAnswer = (tournament: Tournament): boolean => {
  const answer = myAnswer(tournament)
  return isStillOn(tournament) && (answer === undefined || answer === 'maybe')
}

/** How many tournaments wait for my answer, in words. */
export const waitingText = (count: number): string => `${counted(count, 'tournament')} ${count === 1 ? 'waits' : 'wait'} for your answer`

export function StatusBadge({ status }: { status: Tournament['status'] }) {
  return <Pill tone={STATUS_TONES[status]}>{APPLICATION_LABELS[status]}</Pill>
}

const deadlineText = (applyBy: string): string => {
  const days = daysUntil(applyBy)
  const day = formatDay(dayStart(applyBy))
  if (days < 0) return `The deadline was ${day}`
  if (days === 0) return 'Apply today'
  return `Apply by ${day} (${days === 1 ? 'tomorrow' : `in ${days} days`})`
}

/** Whether the team can still apply. */
export const canApply = (tournament: Tournament) => tournament.status === 'notApplied' && !isPast(tournament)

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
          {username === null ? name : <a href={`https://t.me/${username}`} target="_blank" rel="noreferrer" title="Open their Telegram chat" className="link">{name}</a>}
        </Fragment>
      ))}
    </IconLine>
  )
}

const COUNTS = {
  in: { icon: CircleCheck, label: 'joining', color: 'text-success' },
  maybe: { icon: CircleQuestionMark, label: 'maybe', color: 'text-warning' },
  out: { icon: CircleX, label: 'can\'t join', color: 'text-muted-foreground' }
}

/** The card's tone for each answer. */
export const AVAILABILITY_TONES = { in: 'joining', maybe: 'maybe', out: 'out' } as const

export function AvailabilityIcon({ availability }: { availability: keyof typeof COUNTS }) {
  const { icon: Icon, color } = COUNTS[availability]
  return <Icon aria-hidden className={`size-4 shrink-0 ${color}`} />
}

/** An icon and a number, its meaning and the names counted as the tooltip and for screen readers. */
function Count({ availability, count, names = [] }: { availability: keyof typeof COUNTS; count: number; names?: string[] }) {
  const meaning = `${count} ${COUNTS[availability].label}`
  return (
    // The end: the tooltip grows to the left, never past a phone's right edge. Focusable: a tap shows the tooltip
    <span role="img" tabIndex={0} aria-label={names.length > 0 ? `${meaning}: ${names.join(', ')}` : meaning} className="group relative ml-1 inline-flex items-center justify-end gap-1 align-bottom">
      <AvailabilityIcon availability={availability} />
      {count}
      <Tooltip>{[meaning, ...names].join('\n')}</Tooltip>
    </span>
  )
}

const namesOf = (players: Player[], availability: Player['availability']) => players.filter(player => player.availability === availability).map(({ name }) => name)

type Matching = keyof typeof MATCHING_LABELS

export const playsAs = (matching: Matching) => (player: Player) => (player.matching ?? 'unset') === matching

/** The groups to show: who did not say what they play as only when there are some. */
export const matchingsOf = ({ unset }: Tournament['headcount']): Matching[] => unset.in + unset.maybe > 0 ? ['fmp', 'mmp', 'unset'] : ['fmp', 'mmp']

/** How many join and may, of those who play as `matching`, named when `players` are given. */
function MatchingCounts({ matching, headcount, players = [] }: { matching: Matching; headcount: Tournament['headcount']; players?: Player[] }) {
  const { in: joining, maybe } = headcount[matching]
  const playing = players.filter(playsAs(matching))
  return (
    <>
      <strong>{MATCHING_LABELS[matching]}</strong>
      {' '}
      <Count availability="in" count={joining} names={namesOf(playing, 'in')} />
      {' '}
      {maybe > 0 && <Count availability="maybe" count={maybe} names={namesOf(playing, 'maybe')} />}
    </>
  )
}

/** How many can play, and cannot, with their names as the tooltip; a guest gets no names. */
export function Headcount({ headcount, players }: Pick<Tournament, 'headcount' | 'players'>) {
  return (
    <ul className="flex flex-wrap gap-x-5">
      {matchingsOf(headcount).map(matching => <li key={matching}><MatchingCounts matching={matching} headcount={headcount} players={players} /></li>)}
      {headcount.out > 0 && <li className="border-l border-border pl-5"><Count availability="out" count={headcount.out} names={namesOf(players, 'out')} /></li>}
    </ul>
  )
}

export function When({ details: { startDate, endDate } }: Pick<Tournament, 'details'>) {
  return <IconLine icon={CalendarDays} className="font-medium">{formatDays(startDate, endDate)}</IconLine>
}

export function Where({ details: { location, locationUrl } }: Pick<Tournament, 'details'>) {
  return <IconLine icon={MapPin} className="font-medium"><Place name={location} url={locationUrl} /></IconLine>
}

/** When, where, how it is played, and the application. */
export function TournamentSummary({ tournament }: { tournament: Tournament }) {
  const { details: { division, format, surface, level, applyBy }, applicants } = tournament
  const played = [division && DIVISION_LABELS[division], format && FORMAT_LABELS[format], surface && SURFACE_LABELS[surface], level && LEVEL_LABELS[level]].filter(Boolean)
  return (
    <>
      <When details={tournament.details} />
      <Where details={tournament.details} />
      {played.length > 0 && <IconLine icon={Disc3}>{played.join(' · ')}</IconLine>}
      {canApply(tournament) && <Deadline applyBy={applyBy} unknown="Application deadline not announced yet" />}
      {applicants.length > 0 && <Applicants applicants={applicants} label="In charge of applying: " />}
    </>
  )
}
