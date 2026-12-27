import { createFileRoute } from '@tanstack/react-router'
import { Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { NotFound } from '@/app/notFound'
import { BackLink } from '@/app/backLink'
import { ButtonLink } from '@/components/ui/actions/buttonLink'
import { Card } from '@/components/ui/layout/card'
import { ExpandButton } from '@/components/ui/actions/expandButton'
import { Page } from '@/components/ui/layout/page'
import { AVAILABILITY_TONES } from '@/features/tournaments/availability'
import { DeleteTournament } from '@/features/tournaments/deleteTournament'
import { Details } from '@/features/tournaments/details'
import { KeyFacts } from '@/features/tournaments/keyFacts'
import { MyAnswer } from '@/features/tournaments/myAnswer'
import { PlayerLists } from '@/features/tournaments/playerLists'
import { StatusSelect } from '@/features/tournaments/status'
import { isPast, myAnswer } from '@/features/tournaments/tournament'
import { useCan } from '@/lib/auth'
import { ensureOneOf, useOneOf } from '@/lib/oneOf'
import { useOrpc } from '@/lib/orpc'

export const Route = createFileRoute('/tournaments/$id')({
  loader: ({ context: { orpc, queryClient }, params: { id } }) => ensureOneOf(queryClient, orpc.tournaments.queryOptions(), id),
  notFoundComponent: () => <NotFound to="/tournaments" />,
  component: TournamentPage
})

function TournamentPage() {
  const { id } = Route.useParams()
  const can = useCan()
  const tournament = useOneOf(useOrpc().tournaments.queryOptions(), id)
  const [deleting, setDeleting] = useState(false)
  const answer = myAnswer(tournament)
  const answerable = !isPast(tournament)
  return (
    <Page
      back={<BackLink to="/tournaments" />}
      title={tournament.details.name}
      beside={<StatusSelect id={tournament.id} status={tournament.status} />}
      actions={(
        <>
          <ButtonLink to="/tournaments/edit/$id" params={{ id }} variant="outline" size="sm" icon={Pencil}>Edit</ButtonLink>
          {can('deleteTournaments') && <ExpandButton variant="danger" icon={Trash2} open={deleting} setOpen={setDeleting}>Delete</ExpandButton>}
        </>
      )}
    >
      {deleting && <DeleteTournament id={tournament.id} onBack={() => { setDeleting(false) }} />}
      {/* While the answer's form is open, the card next to it keeps its height */}
      <div className="grid gap-4 has-[form]:items-start lg:grid-cols-3">
        <KeyFacts tournament={tournament} className={answerable ? 'lg:col-span-2' : 'lg:col-span-3'} />
        {answerable && <Card tone={answer && AVAILABILITY_TONES[answer]} aria-label="Your answer"><MyAnswer large tournament={tournament} /></Card>}
      </div>
      <Details details={tournament.details} />
      <PlayerLists tournament={tournament} />
    </Page>
  )
}
