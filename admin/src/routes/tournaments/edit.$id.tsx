import { createFileRoute, notFound } from '@tanstack/react-router'
import { TournamentForm } from '@/components/tournaments/tournamentForm'
import { TournamentNotFound } from '@/components/tournaments/tournamentNotFound'

export const Route = createFileRoute('/tournaments/edit/$id')({
  loader: async ({ context: { orpc, queryClient }, params }) => {
    const tournament = (await queryClient.fetchQuery(orpc.tournaments.queryOptions())).find(({ id }) => String(id) === params.id)
    if (!tournament) throw notFound()
    return tournament
  },
  notFoundComponent: TournamentNotFound,
  component: EditTournament
})

function EditTournament() {
  // As opened, not a live query: a version read again under the form would let Save overwrite someone else's edit
  const { id, version, details, players } = Route.useLoaderData()
  // One day is an empty last day, so that moving the first day moves the tournament
  const endDate = details.endDate === details.startDate ? undefined : details.endDate
  const captainIds = players.filter(({ captain }) => captain).map(player => player.id)
  const candidates = players.filter(({ availability, addedBy }) => availability === 'in' && addedBy === null)
  return <TournamentForm draft={{ ...details, endDate, captainIds }} stored={{ id, version, candidates }} />
}
