import { createFileRoute } from '@tanstack/react-router'
import { useMe } from '@/auth'
import { TournamentForm } from '@/components/tournaments/tournamentForm'

export const Route = createFileRoute('/tournaments/new')({ component: NewTournament })

function NewTournament() {
  const { name } = useMe()
  // Whoever adds it applies, unless they say otherwise
  return <TournamentForm draft={{ name: '', startDate: '', endDate: '', location: '', applicant: name }} />
}
