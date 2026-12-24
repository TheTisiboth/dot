import { useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { CalendarDays, CircleQuestionMark } from 'lucide-react'
import { z } from 'zod'
import { MyAnswer } from '@/components/tournaments/myAnswer'
import { Headcount, StatusBadge, type Tournament, TournamentSummary, isPast } from '@/components/tournaments/tournamentSummary'
import { buttonVariants } from '@/components/ui/button'
import { CARD } from '@/components/ui/card'
import { Labelled } from '@/components/ui/labelled'
import { Page } from '@/components/ui/page'
import { type Option, Select } from '@/components/ui/select'
import { Tabs, tab } from '@/components/ui/tabs'
import { APPLICATION_LABELS, AVAILABILITY_LABELS, dayStart, formatMonth } from '@/format'
import { useOrpc } from '@/orpc'

const searchSchema = z.object({
  when: z.literal('past').optional().catch(undefined),
  /** Mine: none yet or Maybe (`open`), or this one. */
  answer: z.enum(['open', 'in', 'maybe', 'out']).optional().catch(undefined),
  status: z.custom<Tournament['status']>(value => typeof value === 'string' && Object.hasOwn(APPLICATION_LABELS, value)).optional().catch(undefined)
})

export const Route = createFileRoute('/tournaments/')({
  validateSearch: searchSchema,
  loader: ({ context: { orpc, queryClient } }) => queryClient.ensureQueryData(orpc.tournaments.queryOptions()),
  component: Tournaments
})

type Answer = z.infer<typeof searchSchema>['answer']

const ANSWER_OPTIONS: Option[] = [['', 'Any'], ['open', 'To answer'], ...Object.entries(AVAILABILITY_LABELS)]
const STATUS_OPTIONS: Option[] = [['', 'Any'], ...Object.entries(APPLICATION_LABELS)]

const myAnswer = ({ players }: Tournament) => players.find(({ mine }) => mine)?.availability

/** No answer of mine yet, or a Maybe, for a tournament the team still plays. */
const toAnswer = (tournament: Tournament): boolean => {
  const answer = myAnswer(tournament)
  return tournament.status !== 'notAccepted' && tournament.status !== 'cancelled' && (answer === undefined || answer === 'maybe')
}

const answered = (answer: Answer) => (tournament: Tournament): boolean =>
  answer === undefined || (answer === 'open' ? toAnswer(tournament) : myAnswer(tournament) === answer)

/** Consecutive tournaments that start in the same month, under it. */
const byMonth = (tournaments: Tournament[]) => tournaments.reduce<{ month: string; tournaments: Tournament[] }[]>((groups, tournament) => {
  const month = formatMonth(dayStart(tournament.details.startDate))
  const last = groups.at(-1)
  if (last?.month === month) last.tournaments.push(tournament)
  else groups.push({ month, tournaments: [tournament] })
  return groups
}, [])

function TournamentCard({ tournament }: { tournament: Tournament }) {
  const { id, status, details: { name } } = tournament
  return (
    <li className={`${CARD} flex flex-col gap-2`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold"><Link to="/tournaments/$id" params={{ id: String(id) }} className="underline hover:no-underline">{name}</Link></h3>
        <StatusBadge status={status} />
      </div>
      <TournamentSummary tournament={tournament} />
      <div className="mt-auto flex flex-col items-start gap-2 border-t border-border pt-3">
        <Headcount {...tournament} />
        {!isPast(tournament) && <MyAnswer tournament={tournament} />}
        <Link to="/tournaments/$id" params={{ id: String(id) }} aria-label={`See players and details of ${name}`} className={buttonVariants({ variant: 'outline', size: 'sm' })}>See players and details</Link>
      </div>
    </li>
  )
}

function Tournaments() {
  const orpc = useOrpc()
  const { when, answer, status } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data: tournaments } = useSuspenseQuery(orpc.tournaments.queryOptions())
  // They come soonest first: the last one played is the first of the past ones
  const inTab = when === 'past' ? tournaments.filter(isPast).reverse() : tournaments.filter(tournament => !isPast(tournament))
  const shown = inTab.filter(answered(answer)).filter(tournament => status === undefined || tournament.status === status)
  const noneText = when === 'past' ? 'No past tournament.' : 'No tournament ahead. Add the next one!'
  const waiting = when === 'past' ? 0 : inTab.filter(toAnswer).length
  const nextMonth = tournaments.find(tournament => !isPast(tournament))?.details.startDate.slice(0, 7)
  return (
    <Page
      title="Tournaments"
      actions={(
        <>
          <Link to="/calendar" search={{ month: nextMonth }} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            <CalendarDays aria-hidden className="size-4" />
            Month view
          </Link>
          <Link to="/tournaments/new" className={buttonVariants({ size: 'sm' })}>Add a tournament</Link>
        </>
      )}
    >
      <Tabs label="Which tournaments">
        <Link from={Route.fullPath} search={previous => ({ ...previous, when: undefined })} {...tab(when !== 'past')}>Upcoming</Link>
        <Link from={Route.fullPath} search={previous => ({ ...previous, when: 'past' })} {...tab(when === 'past')}>Past</Link>
      </Tabs>
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
        <Labelled label="Your answer">
          <Select value={answer ?? ''} options={ANSWER_OPTIONS} onPick={value => { void navigate({ search: previous => ({ ...previous, answer: searchSchema.shape.answer.parse(value) }), replace: true }) }} className="w-36" />
        </Labelled>
        <Labelled label="Our application">
          <Select value={status ?? ''} options={STATUS_OPTIONS} onPick={value => { void navigate({ search: previous => ({ ...previous, status: searchSchema.shape.status.parse(value) }), replace: true }) }} className="w-72 max-w-full" />
        </Labelled>
        {waiting > 0 && answer !== 'open' && (
          <p className="flex min-h-9 flex-wrap items-center gap-x-1.5 text-amber-800">
            <CircleQuestionMark aria-hidden className="size-4 shrink-0" />
            {waiting === 1 ? '1 tournament waits for your answer.' : `${waiting} tournaments wait for your answer.`}
            <Link from={Route.fullPath} search={previous => ({ ...previous, answer: 'open', status: undefined })} className="font-medium underline hover:no-underline">{waiting === 1 ? 'Show it' : 'Show them'}</Link>
          </p>
        )}
      </div>
      {shown.length === 0
        ? (
            <p className="flex flex-col items-center gap-1 py-6 text-center text-muted-foreground">
              {inTab.length === 0 ? noneText : 'No tournament matches these filters.'}
              {inTab.length > 0 && <Link from={Route.fullPath} search={previous => ({ ...previous, answer: undefined, status: undefined })} className="underline">Show all</Link>}
            </p>
          )
        : (
            <div className="grid items-start gap-4 lg:grid-cols-2">
              {byMonth(shown).map(({ month, tournaments: inMonth }) => (
                <section key={month} className="flex min-w-0 flex-col gap-2">
                  <h2 className="font-semibold text-muted-foreground">{month}</h2>
                  <ul className="flex flex-col gap-3">{inMonth.map(tournament => <TournamentCard key={tournament.id} tournament={tournament} />)}</ul>
                </section>
              ))}
            </div>
          )}
    </Page>
  )
}
