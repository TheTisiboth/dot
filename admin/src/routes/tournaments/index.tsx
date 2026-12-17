import { useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { MyAnswer } from '@/components/tournaments/myAnswer'
import { Headcount, StatusBadge, type Tournament, TournamentSummary, isPast } from '@/components/tournaments/tournamentSummary'
import { buttonVariants } from '@/components/ui/button'

export const Route = createFileRoute('/tournaments/')({
  validateSearch: (search: Record<string, unknown>): { when?: 'past' } => ({ when: search.when === 'past' ? 'past' : undefined }),
  loader: ({ context: { orpc, queryClient } }) => queryClient.ensureQueryData(orpc.tournaments.queryOptions()),
  component: Tournaments
})

function TournamentCard({ tournament }: { tournament: Tournament }) {
  const { id, status, details: { name } } = tournament
  return (
    <li className="flex flex-col gap-2 rounded-md border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold"><Link to="/tournaments/$id" params={{ id: String(id) }} className="hover:underline">{name}</Link></h2>
        <StatusBadge status={status} />
      </div>
      <TournamentSummary tournament={tournament} />
      <div className="mt-auto flex flex-col items-start gap-2 border-t border-border pt-3">
        <Headcount {...tournament} />
        {!isPast(tournament) && <MyAnswer tournament={tournament} />}
        <Link to="/tournaments/$id" params={{ id: String(id) }} aria-label={`See players and details of ${name}`} className={buttonVariants({ variant: 'ghost', size: 'sm', className: 'border border-border' })}>See players and details</Link>
      </div>
    </li>
  )
}

function Tournaments() {
  const { orpc } = Route.useRouteContext()
  const { when } = Route.useSearch()
  const { data: tournaments } = useSuspenseQuery(orpc.tournaments.queryOptions())
  // They come soonest first: the last one played is the first of the past ones
  const shown = when === 'past' ? tournaments.filter(isPast).reverse() : tournaments.filter(tournament => !isPast(tournament))
  return (
    <div className="flex flex-col gap-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Which tournaments" className="flex gap-1">
          <Link to="/tournaments" className={buttonVariants({ variant: when === 'past' ? 'ghost' : 'default', size: 'sm' })}>Upcoming</Link>
          <Link to="/tournaments" search={{ when: 'past' }} className={buttonVariants({ variant: when === 'past' ? 'default' : 'ghost', size: 'sm' })}>Past</Link>
        </nav>
        <Link to="/tournaments/new" className={buttonVariants({ size: 'sm' })}>Add a tournament</Link>
      </div>
      {shown.length === 0
        ? <p className="py-6 text-center text-muted-foreground">{when === 'past' ? 'No past tournament.' : 'No tournament ahead. Add the next one!'}</p>
        : <ul className="grid gap-3 lg:grid-cols-2">{shown.map(tournament => <TournamentCard key={tournament.id} tournament={tournament} />)}</ul>}
    </div>
  )
}
