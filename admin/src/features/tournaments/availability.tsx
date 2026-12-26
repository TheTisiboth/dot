import { CircleCheck, CircleQuestionMark, CircleX } from 'lucide-react'
import { type Availability } from './tournament'

const LOOKS = {
  in: { icon: CircleCheck, color: 'text-success' },
  maybe: { icon: CircleQuestionMark, color: 'text-warning' },
  out: { icon: CircleX, color: 'text-muted-foreground' }
}

/** The card's tone for each answer. */
export const AVAILABILITY_TONES = { in: 'joining', maybe: 'maybe', out: 'out' } as const

export function AvailabilityIcon({ availability }: { availability: Availability }) {
  const { icon: Icon, color } = LOOKS[availability]
  return <Icon aria-hidden className={`size-4 shrink-0 ${color}`} />
}
