import { useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react'
import { ANSWERED } from '@/features/tournaments/myAnswer'
import { AvailabilityIcon, type Tournament } from '@/features/tournaments/tournamentSummary'
import { buttonVariants } from '@/components/ui/button'
import { Page } from '@/components/ui/page'
import { Pill } from '@/components/ui/pill'
import { SectionTitle } from '@/components/ui/sectionTitle'
import { Speech } from '@/components/ui/speech'
import { APPLICATION_LABELS } from '@/features/tournaments/labels'
import { WEEKDAYS, dayStart, formatDay, formatMonth, formatTime, twoDigits } from '@/lib/format'
import { type ApiOutputs, useOrpc } from '@/lib/orpc'

/** YYYY-MM, as the search params and the API name a month. */
const monthOf = (date: Date) => `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}`

/** Day `day` of the month `by` months after `month`; day 0 is the last of the month before, as `Date` counts. */
const dayOfMonth = (month: string, by: number, day: number) => {
  const first = dayStart(`${month}-01`)
  return new Date(first.getFullYear(), first.getMonth() + by, day)
}

export const Route = createFileRoute('/calendar')({
  validateSearch: z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional().catch(undefined) }),
  loaderDeps: ({ search: { month = monthOf(new Date()) } }) => ({ month }),
  loader: ({ context: { orpc, queryClient }, deps: { month } }) => Promise.all([
    queryClient.ensureQueryData(orpc.monthTrainings.queryOptions({ input: { month } })),
    queryClient.ensureQueryData(orpc.tournaments.queryOptions()),
    queryClient.ensureQueryData(orpc.sharedCalendarLink.queryOptions())
  ]),
  component: Calendar
})

type Training = ApiOutputs['monthTrainings'][number]

// The team's week starts on Monday
const WEEK = [...WEEKDAYS.slice(1), WEEKDAYS[0]]

/** Each day of `month`, with its trainings and the tournaments on it that are still on. */
const monthDays = (month: string, trainings: Training[], tournaments: Tournament[]) =>
  Array.from({ length: dayOfMonth(month, 1, 0).getDate() }, (_, index) => {
    const day = dayOfMonth(month, 0, index + 1)
    const isoDay = `${month}-${twoDigits(index + 1)}`
    return {
      day,
      trainings: trainings.filter(({ startsAt }) => startsAt.toDateString() === day.toDateString()),
      tournaments: tournaments.filter(({ status, details: { startDate, endDate } }) => status !== 'notAccepted' && status !== 'cancelled' && startDate <= isoDay && isoDay <= endDate)
    }
  })

const ENTRY = 'rounded-control px-2 py-1 text-xs wrap-anywhere'

function TrainingEntry({ training: { startsAt, location: { name, url }, cancelled, cancelReason, title = 'Training' } }: { training: Training }) {
  const place = url ? <a href={url} target="_blank" rel="noreferrer" title="Open the map" className="link">{name}</a> : name
  return (
    <p className={`${ENTRY} bg-muted`}>
      {cancelled && <span className="mb-1 block"><Pill tone="danger">Cancelled</Pill></span>}
      <span className={cancelled ? 'line-through' : ''}>
        <strong>{`${formatTime(startsAt)} ${title}`}</strong>
        {' · '}
        {place}
      </span>
      {cancelReason && (
        <span className="mt-1 block">
          <span className="text-muted-foreground">Reason:</span>
          {' '}
          {cancelReason}
        </span>
      )}
    </p>
  )
}

/** Its colour says whether the team goes, as its last line; the icon, on white to show on either colour, my answer. */
function TournamentEntry({ tournament: { id, status, details: { name, location }, players } }: { tournament: Tournament }) {
  const mine = players.find(player => player.mine)?.availability
  return (
    <Link to="/tournaments/$id" params={{ id: String(id) }} className={`${ENTRY} block ${status === 'confirmed' ? 'bg-primary text-primary-foreground' : 'bg-tram'}`}>
      {mine && <span role="img" aria-label={ANSWERED[mine]} className="mr-1 inline-flex rounded-full bg-field align-text-bottom"><AvailabilityIcon availability={mine} /></span>}
      <strong className="underline">{name}</strong>
      {` · ${location}`}
      <span className="block">{APPLICATION_LABELS[status]}</span>
    </Link>
  )
}

const TODAY = 'rounded-control bg-tram px-1.5 text-ink'

/** One day: a cell of the month on a wide screen, an entry of a list on a phone, where the empty days are left out. */
function Day({ day, trainings, tournaments }: { day: Date; trainings: Training[]; tournaments: Tournament[] }) {
  const isToday = day.toDateString() === new Date().toDateString()
  const empty = trainings.length + tournaments.length === 0
  return (
    <li
      // The first one goes under its weekday, the others follow
      style={day.getDate() === 1 ? { gridColumnStart: WEEK.indexOf(WEEKDAYS[day.getDay()]) + 1 } : undefined}
      className={`flex min-w-0 flex-col gap-1 rounded-control border-2 p-2 sm:min-h-26 sm:p-1.5 ${empty ? 'border-transparent bg-white/7 max-sm:hidden' : 'paper border-ink bg-card [--ring:var(--primary)]'}`}
    >
      <p aria-current={isToday ? 'date' : undefined} className={`text-sm sm:text-xs ${isToday ? 'font-bold' : 'text-muted-foreground'}`}>
        <span className={`sm:sr-only ${isToday ? TODAY : ''}`}>{formatDay(day)}</span>
        <span aria-hidden className={`inline-block max-sm:hidden ${isToday ? TODAY : 'px-1'}`}>{day.getDate()}</span>
      </p>
      {tournaments.map(tournament => <TournamentEntry key={tournament.id} tournament={tournament} />)}
      {trainings.map(training => <TrainingEntry key={training.startsAt.getTime()} training={training} />)}
    </li>
  )
}

function Calendar() {
  const orpc = useOrpc()
  const { month } = Route.useLoaderDeps()
  const { data: trainings } = useSuspenseQuery(orpc.monthTrainings.queryOptions({ input: { month } }))
  const { data: tournaments } = useSuspenseQuery(orpc.tournaments.queryOptions())
  const { data: sharedCalendarLink } = useSuspenseQuery(orpc.sharedCalendarLink.queryOptions())

  const days = monthDays(month, trainings, tournaments)
  const arrow = buttonVariants({ variant: 'outline', size: 'icon' })
  const action = buttonVariants({ variant: 'outline', size: 'sm' })

  return (
    <Page
      title="Calendar"
      actions={sharedCalendarLink && (
        <a href={sharedCalendarLink} target="_blank" rel="noreferrer" title="Open it, or subscribe to it in your own calendar" className={action}>
          Shared calendar
          <ExternalLink aria-hidden className="size-4" />
        </a>
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Link to="/calendar" search={{ month: monthOf(dayOfMonth(month, -1, 1)) }} aria-label="Previous month" className={arrow}><ChevronLeft aria-hidden className="size-4" /></Link>
        <Link to="/calendar" search={{ month: monthOf(dayOfMonth(month, 1, 1)) }} aria-label="Next month" className={arrow}><ChevronRight aria-hidden className="size-4" /></Link>
        <SectionTitle>{formatMonth(dayOfMonth(month, 0, 1))}</SectionTitle>
        {month !== monthOf(new Date()) && <Link to="/calendar" className={action}>This month</Link>}
      </div>
      <div aria-hidden className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground max-sm:hidden">
        {WEEK.map(weekday => <span key={weekday}>{weekday.slice(0, 3)}</span>)}
      </div>
      <ol className="grid gap-2 sm:grid-cols-7 sm:gap-1 max-sm:*:col-start-auto!">
        {days.map(day => <Day key={day.day.getTime()} {...day} />)}
      </ol>
      {days.every(day => day.trainings.length + day.tournaments.length === 0) && <Speech><p>No training and no tournament this month.</p></Speech>}
    </Page>
  )
}
