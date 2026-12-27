import { Pill } from '@/components/ui/display/pill'
import { TRAINING_STATE_LABELS } from './labels'
import { Note } from './note'
import { type Training } from './training'

const STATE_TONES = { extra: 'success', moved: 'warning', cancelled: 'danger' } as const satisfies Record<Exclude<Training['state'], 'regular'>, string>

function State({ state }: Pick<Training, 'state'>) {
  // As most are: only the others stand out
  if (state === 'regular') return <span className="text-muted-foreground">{TRAINING_STATE_LABELS[state]}</span>
  return <Pill tone={STATE_TONES[state]}>{TRAINING_STATE_LABELS[state]}</Pill>
}

/** Whether the training is as scheduled, or what changed, why and by whom. */
export function TrainingStatus({ state, changedBy, cancelReason, title }: Training) {
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5">
      <State state={state} />
      {title && <span className="text-xs"><Note label="Instead" text={title} /></span>}
      {cancelReason && <span className="text-xs"><Note label="Reason" text={cancelReason} /></span>}
      {changedBy && <span className="text-xs text-muted-foreground">{`by ${changedBy}`}</span>}
    </span>
  )
}
