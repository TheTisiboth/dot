import { AvailabilityIcon } from './availability'
import { ANSWERED, MATCHING_LABELS } from './labels'
import { type Player } from './tournament'

/** What I answered, in one line, so that the card shows the tournament first; `focused` puts the focus on what changes it. */
export function GivenAnswer({ player: { availability, matching, note }, large, focused, onChange }: { player: Player; large: boolean; focused: boolean; onChange: () => void }) {
  const plays = availability !== 'out'
  const unsaid = plays && !matching
  return (
    <p className="flex flex-wrap items-center gap-x-2">
      {large && <span className="w-full text-muted-foreground">Your answer</span>}
      <AvailabilityIcon availability={availability} />
      <span className={large ? 'text-lg font-bold' : ''}>{plays && matching ? `${ANSWERED[availability]} as ${MATCHING_LABELS[matching]}` : ANSWERED[availability]}</span>
      {note && <span className={`text-muted-foreground ${large ? 'order-last w-full' : ''}`}>{note}</span>}
      {unsaid && <strong>Do you play as female- or male-matching?</strong>}
      <button type="button" autoFocus={focused} className={`py-1 link ${large ? 'ml-auto' : ''}`} onClick={onChange}>{unsaid ? 'Answer' : 'Change'}</button>
    </p>
  )
}
