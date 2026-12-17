import { Link, createFileRoute } from '@tanstack/react-router'
import { TournamentForm } from '@/components/tournaments/tournamentForm'

export const Route = createFileRoute('/tournaments/edit/$id')({
  loader: async ({ context: { orpc, queryClient }, params }) => (await queryClient.fetchQuery(orpc.tournaments.queryOptions())).find(({ id }) => String(id) === params.id),
  component: EditTournament
})

function EditTournament() {
  // As opened, not a live query: a version read again under the form would let Save overwrite someone else's edit
  const tournament = Route.useLoaderData()
  if (!tournament) return (
    <p className="text-sm">
      This tournament is not there, or no longer.
      <Link to="/tournaments" className="underline">Back to the tournaments</Link>
    </p>
  )
  const { id, version, details } = tournament
  // One day is an empty last day, so that moving the first day moves the tournament
  const endDate = details.endDate === details.startDate ? undefined : details.endDate
  return <TournamentForm draft={{ ...details, endDate }} stored={{ id, version }} />
}
