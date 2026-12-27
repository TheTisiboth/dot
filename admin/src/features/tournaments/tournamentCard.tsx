import { Link } from '@tanstack/react-router'
import { Disc3 } from 'lucide-react'
import { ButtonLink } from '@/components/ui/actions/buttonLink'
import { Card, CardTitle } from '@/components/ui/layout/card'
import { IconLine } from '@/components/ui/display/iconLine'
import { Applicants, Deadline } from './application'
import { Headcount } from './headcount'
import { playFacts } from './labels'
import { MyAnswer } from './myAnswer'
import { StatusBadge } from './status'
import { type Tournament, canApply, isPast } from './tournament'
import { When, Where } from './whenWhere'

/** When, where, how it is played, and the application. */
function Summary({ tournament }: { tournament: Tournament }) {
  const { details, applicants } = tournament
  const played = playFacts(details).map(({ value }) => value)
  return (
    <>
      <When details={details} />
      <Where details={details} />
      {played.length > 0 && <IconLine icon={Disc3}>{played.join(' · ')}</IconLine>}
      {canApply(tournament) && <Deadline applyBy={details.applyBy} unknown="Application deadline not announced yet" />}
      {applicants.length > 0 && <Applicants applicants={applicants} label="In charge of applying: " />}
    </>
  )
}

/** A tournament in the list. */
export function TournamentCard({ tournament }: { tournament: Tournament }) {
  const { status, details: { name } } = tournament
  const page = { to: '/tournaments/$id', params: { id: String(tournament.id) } } as const
  return (
    <Card className="flex w-full flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle as="h3" className="min-w-0"><Link {...page} className="link">{name}</Link></CardTitle>
        <StatusBadge status={status} />
      </div>
      <Summary tournament={tournament} />
      <div className="mt-auto flex flex-col items-start gap-3 border-t border-border pt-3">
        <Headcount {...tournament} />
        {!isPast(tournament) && <MyAnswer tournament={tournament} />}
        <ButtonLink {...page} aria-label={`See players and details of ${name}`} variant="outline" size="sm">See players and details</ButtonLink>
      </div>
    </Card>
  )
}
