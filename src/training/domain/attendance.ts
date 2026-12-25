import type { TeamSettings } from '#config/env'
import { hoursBefore } from '#shared/time'
import { type Training } from '#training/domain/calendar'
import { type TrainingPost, skipReason } from '#training/domain/posts'

/** The 👍 count of an announcement against the players a training needs. */
export interface Attendance {
  count: number;
  threshold: number;
}

/** The posts an attendance check may send, named after them. */
export type CheckName = Extract<TrainingPost, 'attendanceReminder' | 'cancellationNotice'>

/** Where one check of a training stands. */
export type CheckStatus = { state: 'armed'; at: Date } | { state: 'fired'; at: Date } | { state: 'skipped'; reason: string }

/** A check missing here is not armed (yet). */
export type CheckStatuses = Partial<Record<CheckName, CheckStatus>>

/** When each attendance check of `training` runs, or why it does not. A time already passed means at once (catch-up). */
export const planChecks = (
  training: Training,
  settings: TeamSettings['attendance'],
  now: Date
): Record<CheckName, Exclude<CheckStatus, { state: 'fired' }>> => {
  if (training.cancelled) {
    const skipped = { state: 'skipped', reason: 'training cancelled' } as const
    return { attendanceReminder: skipped, cancellationNotice: skipped }
  }
  if (now > training.startsAt) {
    const skipped = { state: 'skipped', reason: 'training already started' } as const
    return { attendanceReminder: skipped, cancellationNotice: skipped }
  }
  const planned = (name: CheckName, hours: number) => {
    const reason = skipReason(name, training, settings)
    return reason ? { state: 'skipped', reason } as const : { state: 'armed', at: hoursBefore(training.startsAt, hours) } as const
  }
  return {
    attendanceReminder: planned('attendanceReminder', settings.reminderHoursBefore),
    cancellationNotice: planned('cancellationNotice', settings.cancelHoursBefore)
  }
}

/** Why a due check sends nothing, or undefined when it sends its post: only below the threshold, and only when the training gets that post. */
export const checkSkipReason = (name: CheckName, training: Training, { count, threshold }: Attendance, settings: TeamSettings['attendance']): string | undefined =>
  count >= threshold ? `attendance reached (${count}/${threshold})` : skipReason(name, training, settings)
