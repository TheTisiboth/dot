import { useMutation, useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute, notFound, useNavigate } from '@tanstack/react-router'
import { Clock, Globe, Pencil, Send, Trash2 } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useCan } from '@/auth'
import { BackToTournaments } from '@/components/tournaments/backToTournaments'
import { MyAnswer } from '@/components/tournaments/myAnswer'
import { PlayerLists } from '@/components/tournaments/playerLists'
import { TournamentNotFound } from '@/components/tournaments/tournamentNotFound'
import { AVAILABILITY_TONES, Applicants, Deadline, STATUS_TONES, type Tournament, When, Where, canApply, isPast } from '@/components/tournaments/tournamentSummary'
import { Refusal } from '@/components/ui/refusal'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Select } from '@/components/ui/select'
import { APPLICATION_LABELS, DIVISION_LABELS, FORMAT_LABELS, LEVEL_LABELS, SURFACE_LABELS, formatFee } from '@/format'
import { useOrpc } from '@/orpc'
import { useOptimisticSave } from '@/useOptimisticSave'

export const Route = createFileRoute('/tournaments/$id')({
  loader: async ({ context: { orpc, queryClient }, params: { id } }) => {
    const query = orpc.tournaments.queryOptions()
    const isIn = (tournaments: Tournament[]) => tournaments.some(tournament => String(tournament.id) === id)
    // The list in the cache may be older than a tournament just added
    if (!isIn(await queryClient.ensureQueryData(query)) && !isIn(await queryClient.fetchQuery(query))) throw notFound()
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
const statusOf = (value: string): Tournament['status'] => STATUSES.find(status => status === value) ?? 'notApplied'

/** The status of our application, changed where it is shown. */
function StatusSelect({ id, status }: { id: number; status: Tournament['status'] }) {
  const orpc = useOrpc()
  const change = useMutation(orpc.setTournamentStatus.mutationOptions())
  const { shown, pending, save } = useOptimisticSave(status, change.mutateAsync, input => input.status)
  return (
    <>
      <Select label="Our application" tone={STATUS_TONES[shown]} value={shown} disabled={pending} options={STATUSES.map(value => [value, APPLICATION_LABELS[value]])} onPick={value => { save({ id, status: statusOf(value) }) }} className="max-w-full" />
      <Refusal error={change.error} className="w-full" />
    </>
  )
}

function DeleteTournament({ id, onBack }: { id: number; onBack: () => void }) {
  const orpc = useOrpc()
  const navigate = useNavigate()
  const remove = useMutation(orpc.deleteTournament.mutationOptions({ onSuccess: async () => { await navigate({ to: '/tournaments' }) } }))
  return (
    <span className="flex flex-wrap items-center gap-2">
      Delete it for good, with everyone's answers?
      <Button variant="danger" size="sm" disabled={remove.isPending} onClick={() => { remove.mutate({ id }) }}>Confirm</Button>
      <Button variant="ghost" size="sm" onClick={onBack}>Back</Button>
      <Refusal error={remove.error} />
    </span>
  )
}

// Above these, the notes would push the players off the screen
const LONG_NOTES = { characters: 600, lines: 8 }

function Notes({ notes }: { notes: string }) {
  const [open, setOpen] = useState(false)
  const long = notes.length > LONG_NOTES.characters || notes.split('\n').length > LONG_NOTES.lines
  return (
    <div>
      <h2 className="text-muted-foreground">More info</h2>
      <p className={`wrap-anywhere whitespace-pre-line ${long && !open ? 'line-clamp-6' : ''}`}>{notes}</p>
      {long && <button type="button" aria-expanded={open} className="py-1 underline hover:no-underline" onClick={() => { setOpen(!open) }}>{open ? 'Show less' : 'Show more'}</button>}
    </div>
  )
}

/** How it is played, what it costs, where to read more: only what is known. */
function Details({ details: { division, format, surface, level, teamFee, playerFee, website, telegramGroup, timePlan, notes } }: Tournament) {
  const facts = [
    ['Division', division && DIVISION_LABELS[division]],
    ['Players on the field', format && FORMAT_LABELS[format]],
    ['Surface', surface && SURFACE_LABELS[surface]],
    ['Level', level && LEVEL_LABELS[level]],
    ['Team fee', teamFee === null ? null : formatFee(teamFee)],
    ['Player fee', playerFee === null ? null : formatFee(playerFee)]
  ].filter(([, value]) => value)
  const links = [
    { url: website, label: 'Website', icon: Globe },
    { url: telegramGroup, label: 'Telegram group', icon: Send },
    { url: timePlan, label: 'Time plan', icon: Clock }
  ].filter(({ url }) => url)
  const known = facts.length + links.length > 0
  if (!known && !notes) return null
  return (
    <Card aria-label="Details" className={`grid gap-4 ${known && notes ? 'lg:grid-cols-[1fr_2fr] lg:gap-6' : ''}`}>
      {known && (
        <div className="flex flex-col gap-4">
          {facts.length > 0 && (
            <dl className={`grid grid-cols-2 gap-x-4 gap-y-3 ${notes ? '' : 'sm:grid-cols-3 lg:grid-cols-6'}`}>
              {facts.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="font-medium">{value}</dd>
                </div>
              ))}
            </dl>
          )}
          {links.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {links.map(({ url, label, icon: Icon }) => (
                <a key={label} href={url ?? undefined} target="_blank" rel="noreferrer" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                  <Icon aria-hidden className="size-4" />
                  {label}
                </a>
              ))}
            </div>
          )}
        </div>
      )}
      {notes && <div className={known ? 'border-t border-border pt-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6' : ''}><Notes notes={notes} /></div>}
    </Card>
  )
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <h2 className="text-muted-foreground">{label}</h2>
      {children}
    </div>
  )
}

/** When and where, by when to apply, while the team can, and who does; a guest is not told who. */
function KeyFacts({ tournament, className }: { tournament: Tournament; className: string }) {
  const { applicants, details } = tournament
  return (
    <Card aria-label="Key facts" className={`grid content-start gap-4 sm:grid-cols-2 ${className}`}>
      <Fact label="When"><When details={details} /></Fact>
      <Fact label="Where"><Where details={details} /></Fact>
      {canApply(tournament) && <Fact label="Deadline"><Deadline applyBy={details.applyBy} unknown="Not announced yet" /></Fact>}
      {applicants.length > 0 && <Fact label="In charge of applying"><Applicants applicants={applicants} /></Fact>}
    </Card>
  )
}

function TournamentPage() {
  const { id } = Route.useParams()
  const can = useCan()
  const tournament = useTournament(id)
  const [deleting, setDeleting] = useState(false)
  const mine = tournament.players.find(player => player.mine)
  const answerable = !isPast(tournament)
  return (
    <div className="flex flex-col gap-4 text-sm">
      <BackToTournaments />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
          <h1 className="text-2xl font-semibold wrap-anywhere">{tournament.details.name}</h1>
          <StatusSelect id={tournament.id} status={tournament.status} />
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Link to="/tournaments/edit/$id" params={{ id }} className={buttonVariants({ variant: 'edit', size: 'sm' })}>
            <Pencil aria-hidden className="size-4" />
            Edit
          </Link>
          {can('deleteTournaments') && (deleting
            ? <DeleteTournament id={tournament.id} onBack={() => { setDeleting(false) }} />
            : (
                <Button variant="danger" size="sm" onClick={() => { setDeleting(true) }}>
                  <Trash2 aria-hidden className="size-4" />
                  Delete
                </Button>
              ))}
        </div>
      </div>
      {/* While the answer's form is open, the card next to it keeps its height */}
      <div className="grid gap-4 has-[form]:items-start lg:grid-cols-3">
        <KeyFacts tournament={tournament} className={answerable ? 'lg:col-span-2' : 'lg:col-span-3'} />
        {answerable && <Card tone={mine && AVAILABILITY_TONES[mine.availability]} aria-label="Your answer"><MyAnswer large tournament={tournament} /></Card>}
      </div>
      <Details {...tournament} />
      <PlayerLists tournament={tournament} />
    </div>
  )
}
