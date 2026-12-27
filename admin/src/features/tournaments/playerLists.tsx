import { Plus } from 'lucide-react'
import { type ReactNode, useId, useState } from 'react'
import { Card, CardTitle } from '@/components/ui/layout/card'
import { ExpandButton } from '@/components/ui/actions/expandButton'
import { SectionTitle } from '@/components/ui/layout/sectionTitle'
import { AddPickup } from './addPickup'
import { AVAILABILITY_TONES, AvailabilityIcon } from './availability'
import { Headcount } from './headcount'
import { MatchingsSideBySide, MatchingsStacked, Nobody } from './matchingGroups'
import { PlayerNames } from './playerNames'
import { type Availability, type Tournament, answeredBy } from './tournament'

const TITLES = { in: 'In', maybe: 'Maybe', out: 'Can\'t join' }

function Section({ availability, count, className, children }: { availability: Availability; count: number; className?: string; children: ReactNode }) {
  const titleId = useId()
  return (
    <Card tone={AVAILABILITY_TONES[availability]} aria-labelledby={titleId} className={className}>
      <CardTitle as="h3" id={titleId}>
        <AvailabilityIcon availability={availability} />
        {TITLES[availability]}
        {' '}
        <span className="ml-auto">{count}</span>
      </CardTitle>
      {children}
    </Card>
  )
}

/** Who joins, then who may, by matching; then who cannot, so that nobody asks them again. */
function Sections({ players }: Pick<Tournament, 'players'>) {
  const joining = players.filter(answeredBy('in'))
  const maybe = players.filter(answeredBy('maybe'))
  const out = players.filter(answeredBy('out'))
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Section availability="in" count={joining.length} className={maybe.length > 0 ? 'lg:col-span-2' : 'lg:col-span-3'}>
        {joining.length > 0 ? <MatchingsSideBySide players={joining} /> : <Nobody />}
      </Section>
      {maybe.length > 0 && <Section availability="maybe" count={maybe.length}><MatchingsStacked players={maybe} /></Section>}
      {out.length > 0 && <Section availability="out" count={out.length} className="lg:col-span-3"><PlayerNames players={out} className="gap-x-8 sm:columns-2 lg:columns-3" /></Section>}
    </div>
  )
}

/** For a guest, from whom the API keeps the names. */
function CountsAlone({ headcount }: Pick<Tournament, 'headcount'>) {
  return (
    <Card className="flex flex-col gap-2">
      <Headcount headcount={headcount} players={[]} />
      <p className="text-muted-foreground">Only the team sees who the players are.</p>
    </Card>
  )
}

const answersOf = ({ fmp, mmp, unset, out }: Tournament['headcount']): number => [fmp, mmp, unset].reduce((sum, { in: joining, maybe }) => sum + joining + maybe, out)

/** The players of a tournament, by their answer. */
export function PlayerLists({ tournament: { id, players, headcount } }: { tournament: Tournament }) {
  const [adding, setAdding] = useState(false)
  const unnamed = players.length === 0 && answersOf(headcount) > 0
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionTitle>Players</SectionTitle>
        {!unnamed && <ExpandButton icon={Plus} open={adding} setOpen={setAdding}>Add a pickup</ExpandButton>}
      </div>
      {adding && <AddPickup id={id} onDone={() => { setAdding(false) }} />}
      {unnamed ? <CountsAlone headcount={headcount} /> : <Sections players={players} />}
    </div>
  )
}
