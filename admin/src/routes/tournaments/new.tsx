import { createFileRoute } from '@tanstack/react-router'
import { BackLink } from '@/components/ui/backLink'
import { TournamentForm } from '@/components/tournaments/tournamentForm'
import { Page } from '@/components/ui/page'

export const Route = createFileRoute('/tournaments/new')({
  loader: ({ context: { orpc, queryClient } }) => queryClient.ensureQueryData(orpc.tournamentMembers.queryOptions()),
  component: NewTournament
})

function NewTournament() {
  const members = Route.useLoaderData()
  // Whoever adds it applies, unless they say otherwise
  return <Page back={<BackLink to="/tournaments" />} title="Add a tournament"><TournamentForm draft={{ name: '', startDate: '', location: '', applicantIds: members.filter(({ mine }) => mine).map(({ id }) => id), withAnswers: true }} /></Page>
}
