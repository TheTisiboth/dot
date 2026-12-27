import { useId } from 'react'
import { Tooltip } from '@/components/ui/feedback/tooltip'
import { MATCHING_LABELS } from './labels'
import { PlayerNames } from './playerNames'
import { type Matching, type Player, playsAs } from './tournament'

const MEANINGS = { fmp: 'Female-matching player', mmp: 'Male-matching player' }

/** FMP or MMP, spelled out in its tooltip and for screen readers; focusable: a tap shows the tooltip. */
function MatchingName({ matching }: { matching: Matching }) {
  if (matching === 'unset') return MATCHING_LABELS.unset
  return (
    <span role="img" tabIndex={0} aria-label={`${MATCHING_LABELS[matching]}, ${MEANINGS[matching]}`} className="group relative inline-flex underline decoration-dotted underline-offset-4">
      {MATCHING_LABELS[matching]}
      <Tooltip>{MEANINGS[matching]}</Tooltip>
    </span>
  )
}

export const Nobody = () => <p className="py-1.5 text-muted-foreground">Nobody yet</p>

function MatchingGroup({ matching, players, className }: { matching: Matching; players: Player[]; className?: string }) {
  const titleId = useId()
  return (
    <div role="group" aria-labelledby={titleId} className={className}>
      <h4 id={titleId} className="mb-1 border-b border-foreground/15 pb-1 font-semibold">
        <MatchingName matching={matching} />
        {` · ${players.length}`}
      </h4>
      {players.length > 0 ? <PlayerNames players={players} /> : <Nobody />}
    </div>
  )
}

const groupsOf = (players: Player[]) => (['fmp', 'mmp', 'unset'] as const).map(matching => ({ matching, players: players.filter(playsAs(matching)) }))

const PLACES: Record<Matching, string> = { fmp: '', mmp: 'sm:col-start-2 sm:row-span-2 sm:row-start-1', unset: 'sm:col-start-1' }

/** FMP and MMP side by side, also when nobody is in one, as a line needs both; who did not say goes under the first. */
export function MatchingsSideBySide({ players }: { players: Player[] }) {
  return (
    <div className="grid gap-x-8 gap-y-3 sm:grid-cols-2 sm:grid-rows-[auto_1fr]">
      {groupsOf(players).filter(group => group.matching !== 'unset' || group.players.length > 0).map(group => <MatchingGroup key={group.matching} {...group} className={PLACES[group.matching]} />)}
    </div>
  )
}

/** The groups that have players, one under the other. */
export function MatchingsStacked({ players }: { players: Player[] }) {
  return (
    <div className="flex flex-col gap-3">
      {groupsOf(players).filter(group => group.players.length > 0).map(group => <MatchingGroup key={group.matching} {...group} />)}
    </div>
  )
}
