import type { BotConfig } from '../../config/env'
import { hoursBefore } from '../../shared/time'
import { type Training } from './season'

export type CheckName = 'reminder' | 'cancellation'

export const CHECK_LABELS: Record<CheckName, string> = { reminder: 'Attendance reminder', cancellation: 'Cancellation notice' }

/** Where one check of a training stands. */
export type CheckStatus = { state: 'armed'; at: Date } | { state: 'fired'; at: Date } | { state: 'skipped'; reason: string }

/** A check missing here is not armed (yet). */
export type CheckStatuses = Partial<Record<CheckName, CheckStatus>>

/** When each attendance check of `training` runs, or why it does not. A time already passed means at once (catch-up). */
export const planChecks = (
  training: Training,
  { reminderHoursBefore, cancelHoursBefore }: BotConfig['attendance'],
  now: Date
): Record<CheckName, Exclude<CheckStatus, { state: 'fired' }>> => {
  if (training.cancelled) {
    const skipped = { state: 'skipped', reason: 'training cancelled' } as const
    return { reminder: skipped, cancellation: skipped }
  }
  if (now > training.startsAt) {
    const skipped = { state: 'skipped', reason: 'training already started' } as const
    return { reminder: skipped, cancellation: skipped }
  }
  return {
    reminder: { state: 'armed', at: hoursBefore(training.startsAt, reminderHoursBefore) },
    cancellation: { state: 'armed', at: hoursBefore(training.startsAt, cancelHoursBefore) }
  }
}
