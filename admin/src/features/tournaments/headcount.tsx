import { Tooltip } from '@/components/ui/feedback/tooltip'
import { AvailabilityIcon } from './availability'
import { MATCHING_LABELS } from './labels'
import { type Availability, type Matching, type Player, type Tournament, answeredBy, matchingsOf, playsAs } from './tournament'

const MEANINGS = { in: 'joining', maybe: 'maybe', out: 'can\'t join' }

/** An icon and a number, its meaning and the names of the `players` counted as the tooltip and for screen readers. */
function Count({ availability, count, players }: { availability: Availability; count: number; players: Player[] }) {
  const meaning = `${count} ${MEANINGS[availability]}`
  const names = players.filter(answeredBy(availability)).map(({ name }) => name)
  return (
    // The end: the tooltip grows to the left, never past a phone's right edge. Focusable: a tap shows the tooltip
    <span role="img" tabIndex={0} aria-label={names.length > 0 ? `${meaning}: ${names.join(', ')}` : meaning} className="group relative ml-1 inline-flex items-center justify-end gap-1 align-bottom">
      <AvailabilityIcon availability={availability} />
      {count}
      <Tooltip>{[meaning, ...names].join('\n')}</Tooltip>
    </span>
  )
}

/** How many join and may, of those who play as `matching`. */
function MatchingCounts({ matching, headcount, players }: { matching: Matching } & Pick<Tournament, 'headcount' | 'players'>) {
  const { in: joining, maybe } = headcount[matching]
  const playing = players.filter(playsAs(matching))
  return (
    <>
      <strong>{MATCHING_LABELS[matching]}</strong>
      {' '}
      <Count availability="in" count={joining} players={playing} />
      {' '}
      {maybe > 0 && <Count availability="maybe" count={maybe} players={playing} />}
    </>
  )
}

/** How many can play, and cannot, with their names as the tooltip; a guest gets no names. */
export function Headcount({ headcount, players }: Pick<Tournament, 'headcount' | 'players'>) {
  return (
    <ul className="flex flex-wrap gap-x-5">
      {matchingsOf(headcount).map(matching => <li key={matching}><MatchingCounts matching={matching} headcount={headcount} players={players} /></li>)}
      {headcount.out > 0 && <li className="border-l border-border pl-5"><Count availability="out" count={headcount.out} players={players} /></li>}
    </ul>
  )
}
