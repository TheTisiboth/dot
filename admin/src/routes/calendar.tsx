import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { ExternalLink } from 'lucide-react'
import { z } from 'zod'
import { ButtonAnchor } from '@/components/ui/actions/buttonLink'
import { Page } from '@/components/ui/layout/page'
import { Speech } from '@/components/ui/feedback/speech'
import { daysOf, monthOf } from '@/features/calendar/month'
import { Day, MonthGrid } from '@/features/calendar/monthGrid'
import { MonthNavigation } from '@/features/calendar/monthNavigation'
import { TournamentEntry } from '@/features/tournaments/tournamentEntry'
import { isOn } from '@/features/tournaments/tournament'
import { TrainingEntry } from '@/features/trainings/trainingEntry'
import { useOrpc } from '@/lib/orpc'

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

/** Each day of `month`, with its trainings and the tournaments on it. */
const useMonthDays = (month: string) => {
  const orpc = useOrpc()
  const { data: trainings } = useSuspenseQuery(orpc.monthTrainings.queryOptions({ input: { month } }))
  const { data: tournaments } = useSuspenseQuery(orpc.tournaments.queryOptions())
  return daysOf(month).map(day => ({
    day,
    trainings: trainings.filter(({ startsAt }) => startsAt.toDateString() === day.toDateString()),
    tournaments: tournaments.filter(isOn(day))
  }))
}

function SharedCalendarLink({ href }: { href: string }) {
  return (
    <ButtonAnchor href={href} target="_blank" rel="noreferrer" title="Open it, or subscribe to it in your own calendar" variant="outline" size="sm">
      Shared calendar
      <ExternalLink aria-hidden className="size-4" />
    </ButtonAnchor>
  )
}

function Calendar() {
  const { month } = Route.useLoaderDeps()
  const days = useMonthDays(month)
  const { data: sharedCalendarLink } = useSuspenseQuery(useOrpc().sharedCalendarLink.queryOptions())
  return (
    <Page title="Calendar" actions={sharedCalendarLink && <SharedCalendarLink href={sharedCalendarLink} />}>
      <MonthNavigation month={month} />
      <MonthGrid>
        {days.map(({ day, trainings, tournaments }) => (
          <Day key={day.getTime()} day={day} empty={trainings.length + tournaments.length === 0}>
            {tournaments.map(tournament => <TournamentEntry key={tournament.id} tournament={tournament} />)}
            {trainings.map(training => <TrainingEntry key={training.startsAt.getTime()} {...training} />)}
          </Day>
        ))}
      </MonthGrid>
      {days.every(({ trainings, tournaments }) => trainings.length + tournaments.length === 0) && <Speech><p>No training and no tournament this month.</p></Speech>}
    </Page>
  )
}
