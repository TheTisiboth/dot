import { useMutation, useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute, notFound, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { useCan } from '@/auth'
import { MyAnswer } from '@/components/tournaments/myAnswer'
import { PlayerLists } from '@/components/tournaments/playerLists'
import { TournamentNotFound } from '@/components/tournaments/tournamentNotFound'
import { StatusBadge, type Tournament, TournamentSummary, isPast } from '@/components/tournaments/tournamentSummary'
import { Refusal } from '@/components/ui/refusal'
import { Button, buttonVariants } from '@/components/ui/button'
import { INPUT } from '@/components/ui/input'
import { Labelled } from '@/components/ui/labelled'
import { APPLICATION_LABELS } from '@/format'
import { useOrpc } from '@/orpc'
import { useOptimisticSave } from '@/useOptimisticSave'

export const Route = createFileRoute('/tournaments/$id')({
  loader: async ({ context: { orpc, queryClient }, params: { id } }) => {
    if (!(await queryClient.ensureQueryData(orpc.tournaments.queryOptions())).some(tournament => String(tournament.id) === id)) throw notFound()
  },
  notFoundComponent: TournamentNotFound,
  component: TournamentPage
})

/** The tournament of the page, also when it is deleted while open. */
const useTournament = (id: string): Tournament => {
  const { data: tournament } = useSuspenseQuery(useOrpc().tournaments.queryOptions({ select: tournaments => tournaments.find(candidate => String(candidate.id) === id) }))
  if (!tournament) throw notFound()
  return tournament
}

const STATUSES = Object.keys(APPLICATION_LABELS) as Tournament['status'][]

function StatusSelect({ id, status }: { id: number; status: Tournament['status'] }) {
  const orpc = useOrpc()
  const change = useMutation(orpc.setTournamentStatus.mutationOptions())
  const { shown, pending, save } = useOptimisticSave(status, change.mutateAsync, input => input.status)
  return (
    <div className="flex flex-col gap-1">
      <Labelled label="Our application">
        <select value={shown} disabled={pending} onChange={({ target: { value } }) => { save({ id, status: value as Tournament['status'] }) }} className={`${INPUT} self-start`}>
          {STATUSES.map(value => <option key={value} value={value}>{APPLICATION_LABELS[value]}</option>)}
        </select>
      </Labelled>
      <Refusal error={change.error} />
    </div>
  )
}

function DeleteTournament({ id, onBack }: { id: number; onBack: () => void }) {
  const orpc = useOrpc()
  const navigate = useNavigate()
  const remove = useMutation(orpc.deleteTournament.mutationOptions({ onSuccess: async () => { await navigate({ to: '/tournaments' }) } }))
  return (
    <span className="flex flex-wrap items-center gap-2">
      Delete it for good, with everyone's answers?
      <Button size="sm" disabled={remove.isPending} onClick={() => { remove.mutate({ id }) }}>Confirm</Button>
      <Button variant="ghost" size="sm" onClick={onBack}>Back</Button>
      <Refusal error={remove.error} />
    </span>
  )
}

function MoreInfo({ details: { teamFee, playerFee, website, telegramGroup, timePlan, notes } }: Tournament) {
  return (
    <>
      {teamFee && <p>{`Team fee: ${teamFee}`}</p>}
      {playerFee && <p>{`Player fee: ${playerFee}`}</p>}
      {(website ?? telegramGroup ?? timePlan) && (
        <p className="flex flex-wrap gap-x-4">
          {website && <a href={website} target="_blank" rel="noreferrer" className="underline">Website</a>}
          {telegramGroup && <a href={telegramGroup} target="_blank" rel="noreferrer" className="underline">Telegram group</a>}
          {timePlan && <a href={timePlan} target="_blank" rel="noreferrer" className="underline">Time plan</a>}
        </p>
      )}
      {notes && <p className="whitespace-pre-line">{notes}</p>}
    </>
  )
}

function TournamentPage() {
  const { id } = Route.useParams()
  const can = useCan()
  const tournament = useTournament(id)
  const [deleting, setDeleting] = useState(false)
  return (
    <div className="flex max-w-3xl flex-col gap-4 text-sm">
      <Link to="/tournaments" className="self-start underline">Back to the tournaments</Link>
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-semibold">{tournament.details.name}</h1>
        <StatusBadge status={tournament.status} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Link to="/tournaments/edit/$id" params={{ id }} className={buttonVariants({ variant: 'ghost', size: 'sm', className: 'border border-border' })}>Edit</Link>
        {can('deleteTournaments') && (deleting
          ? <DeleteTournament id={tournament.id} onBack={() => { setDeleting(false) }} />
          : <Button variant="ghost" size="sm" className="border border-border" onClick={() => { setDeleting(true) }}>Delete</Button>)}
      </div>
      <section aria-label="About" className="flex flex-col gap-2 rounded-md border border-border bg-card p-4">
        <TournamentSummary tournament={tournament} />
        <MoreInfo {...tournament} />
      </section>
      <StatusSelect id={tournament.id} status={tournament.status} />
      {!isPast(tournament) && <MyAnswer tournament={tournament} />}
      <PlayerLists tournament={tournament} />
    </div>
  )
}
