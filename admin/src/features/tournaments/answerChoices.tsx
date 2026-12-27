import { Button } from '@/components/ui/actions/button'
import { PillGroup } from '@/components/ui/layout/pillGroup'
import { AVAILABILITY_LABELS } from './labels'
import { type Availability } from './tournament'

const AVAILABILITIES = Object.keys(AVAILABILITY_LABELS) as Availability[]

/** Whether I can play the tournament of this `name`, one tap each. */
export function AnswerChoices({ name, shown, disabled, onPick }: { name: string; shown: Availability | undefined; disabled: boolean; onPick: (availability: Availability) => void }) {
  return (
    <PillGroup role="group" aria-label={`Can you play ${name}?`} boxed>
      {AVAILABILITIES.map(availability => (
        <Button key={availability} size="sm" variant="choice" aria-pressed={shown === availability} disabled={disabled} onClick={() => { onPick(availability) }}>{AVAILABILITY_LABELS[availability]}</Button>
      ))}
    </PillGroup>
  )
}
