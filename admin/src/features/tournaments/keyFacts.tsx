import { Card } from '@/components/ui/layout/card'
import { Fact, Facts } from '@/components/ui/display/facts'
import { Applicants, Deadline } from './application'
import { type Tournament, canApply } from './tournament'
import { When, Where } from './whenWhere'

/** When and where, by when to apply, while the team can, and who does; a guest is not told who. */
export function KeyFacts({ tournament, className }: { tournament: Tournament; className: string }) {
  const { applicants, details } = tournament
  return (
    <Card aria-label="Key facts" className={className}>
      <Facts className="sm:grid-cols-2">
        <Fact label="When"><When details={details} /></Fact>
        <Fact label="Where"><Where details={details} /></Fact>
        {canApply(tournament) && <Fact label="Application deadline"><Deadline applyBy={details.applyBy} unknown="Not announced yet" /></Fact>}
        {applicants.length > 0 && <Fact label="In charge of applying"><Applicants applicants={applicants} /></Fact>}
      </Facts>
    </Card>
  )
}
