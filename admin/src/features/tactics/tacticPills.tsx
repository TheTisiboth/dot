import { Pill } from '@/components/ui/display/pill'
import { SIDE_LABELS, TACTIC_MODE_LABELS } from './labels'
import { type TacticDetails } from './tactic'

const SIDE_DOTS = { offence: 'bg-primary', defence: 'bg-danger' }

/** Offence or defence, and where it is played. */
export function TacticPills({ side, modes }: Pick<TacticDetails, 'side' | 'modes'>) {
  return (
    <span className="flex flex-wrap gap-1.5">
      <Pill>
        <span aria-hidden className={`mr-1.5 size-2 rounded-full ${SIDE_DOTS[side]}`} />
        {SIDE_LABELS[side]}
      </Pill>
      {modes.map(mode => <Pill key={mode}>{TACTIC_MODE_LABELS[mode]}</Pill>)}
    </span>
  )
}
