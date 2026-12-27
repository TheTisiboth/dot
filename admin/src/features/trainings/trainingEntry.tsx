import { DAY_ENTRY } from '@/components/ui/display/dayEntry'
import { Pill } from '@/components/ui/display/pill'
import { Place } from '@/components/ui/display/place'
import { formatTime } from '@/lib/format'
import { type ApiOutputs } from '@/lib/orpc'
import { Note } from './note'

type MonthTraining = ApiOutputs['monthTrainings'][number]

/** A training on its day of the calendar. */
export function TrainingEntry({ startsAt, location, cancelled, cancelReason, title = 'Training' }: MonthTraining) {
  return (
    <p className={`${DAY_ENTRY} bg-muted`}>
      {cancelled && <span className="mb-1 block"><Pill tone="danger">Cancelled</Pill></span>}
      <span className={cancelled ? 'line-through' : ''}>
        <strong>{`${formatTime(startsAt)} ${title}`}</strong>
        {' · '}
        <Place {...location} />
      </span>
      {cancelReason && <span className="mt-1 block"><Note label="Reason" text={cancelReason} /></span>}
    </p>
  )
}
