import { useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { CalendarDays, CircleQuestionMark, Plus } from 'lucide-react'
import { z } from 'zod'
import { ButtonLink } from '@/components/ui/actions/buttonLink'
import { NoMatch } from '@/components/ui/feedback/noMatch'
import { Page } from '@/components/ui/layout/page'
import { Speech } from '@/components/ui/feedback/speech'
import { Tabs, tab } from '@/components/ui/layout/tabs'
import { isPast, toAnswer, waitingText } from '@/features/tournaments/tournament'
import { NO_FILTERS, TournamentFilters, matchesFilters, tournamentFiltersSchema } from '@/features/tournaments/tournamentFilters'
import { TournamentsByMonth } from '@/features/tournaments/tournamentsByMonth'
import { useOrpc } from '@/lib/orpc'

export const Route = createFileRoute('/tournaments/')({
  validateSearch: tournamentFiltersSchema.extend({ when: z.literal('past').optional().catch(undefined) }),
  loader: ({ context: { orpc, queryClient } }) => queryClient.ensureQueryData(orpc.tournaments.queryOptions()),
  component: Tournaments
})

/** Says that some wait for my answer, and shows them. */
function Waiting({ count }: { count: number }) {
  return (
    <p className="col-span-full flex min-h-10 flex-wrap items-center gap-x-1.5 font-medium">
      <CircleQuestionMark aria-hidden className="size-5 shrink-0 text-tram" />
      {`${waitingText(count)}.`}
      <Link from={Route.fullPath} search={previous => ({ ...previous, ...NO_FILTERS, answer: 'open' })} className="link">{count === 1 ? 'Show it' : 'Show them'}</Link>
    </p>
  )
}

function Tournaments() {
  const orpc = useOrpc()
  const { when, ...filters } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data: tournaments } = useSuspenseQuery(orpc.tournaments.queryOptions())
  const past = when === 'past'
  const ahead = tournaments.filter(tournament => !isPast(tournament))
  // They come soonest first: the last one played is the first of the past ones
  const inTab = past ? tournaments.filter(isPast).reverse() : ahead
  const shown = inTab.filter(matchesFilters(filters))
  const waiting = past ? 0 : ahead.filter(toAnswer).length
  return (
    <Page
      title="Tournaments"
      actions={(
        <>
          <ButtonLink to="/calendar" search={{ month: ahead.at(0)?.details.startDate.slice(0, 7) }} variant="outline" size="sm" icon={CalendarDays}>Month view</ButtonLink>
          <ButtonLink to="/tournaments/new" size="sm" icon={Plus}>Add a tournament</ButtonLink>
        </>
      )}
    >
      <Tabs label="Which tournaments">
        <Link from={Route.fullPath} search={previous => ({ ...previous, when: undefined })} {...tab(!past)}>Upcoming</Link>
        <Link from={Route.fullPath} search={previous => ({ ...previous, when: 'past' })} {...tab(past)}>Past</Link>
      </Tabs>
      <TournamentFilters filters={filters} onChange={change => { void navigate({ search: previous => ({ ...previous, ...change }), replace: true }) }}>
        {waiting > 0 && filters.answer !== 'open' && <Waiting count={waiting} />}
      </TournamentFilters>
      {inTab.length === 0 && <Speech><p>{past ? 'No past tournament.' : 'No tournament ahead. Add the next one!'}</p></Speech>}
      {inTab.length > 0 && shown.length === 0 && <NoMatch noun="tournament" showAll={<Link from={Route.fullPath} search={previous => ({ ...previous, ...NO_FILTERS })} className="self-start link">Show all</Link>} />}
      <TournamentsByMonth tournaments={shown} />
    </Page>
  )
}
