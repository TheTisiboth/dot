import { createFileRoute } from '@tanstack/react-router'
import { TournamentForm } from '@/components/tournaments/tournamentForm'

export const Route = createFileRoute('/tournaments/new')({
  loader: ({ context: { orpc, queryClient } }) => queryClient.ensureQueryData(orpc.tournamentMembers.queryOptions()),
  component: NewTournament
})

function NewTournament() {
  const members = Route.useLoaderData()
  // Whoever adds it applies, unless they say otherwise
  return <TournamentForm draft={{ name: '', startDate: '', location: '', applicantIds: members.filter(({ mine }) => mine).map(({ id }) => id), withAnswers: true }} />
}
