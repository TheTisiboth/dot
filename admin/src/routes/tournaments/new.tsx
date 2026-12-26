import { createFileRoute } from '@tanstack/react-router'
import { BackLink } from '@/components/ui/backLink'
import { NEW_TOURNAMENT } from '@/features/tournaments/tournamentFields'
import { TournamentForm } from '@/features/tournaments/tournamentForm'
import { Page } from '@/components/ui/page'

export const Route = createFileRoute('/tournaments/new')({
  loader: ({ context: { orpc, queryClient } }) => queryClient.ensureQueryData(orpc.tournamentMembers.queryOptions()),
  component: NewTournament
})

function NewTournament() {
  const members = Route.useLoaderData()
  // Whoever adds it applies, unless they say otherwise
  return <Page back={<BackLink to="/tournaments" />} title="Add a tournament"><TournamentForm draft={{ ...NEW_TOURNAMENT, applicantIds: members.filter(({ mine }) => mine).map(({ id }) => id) }} /></Page>
}
