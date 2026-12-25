import type { TeamSettings } from '#config/env'
import { type Training } from '#training/domain/calendar'

/** The messages a training gets. */
export type TrainingPost = 'announcement' | 'keyRequest' | 'trainerRequest' | 'attendanceReminder' | 'cancellationNotice'

/** Why the day-before run posts nothing, with the training posts off. */
export const POSTS_OFF = 'training posts off in the settings'

const OFF = 'off in the settings'

/** Why `post` is not sent for `training`, or undefined when it is: what is sent and what is previewed both ask here. */
export const skipReason = (post: TrainingPost, training: Training, settings: TeamSettings['attendance']): string | undefined => {
  if (training.cancelled) return 'training cancelled'
  if (post === 'trainerRequest' && training.title !== undefined) return 'not a training'
  if (post === 'keyRequest' && !training.keyRequestEnabled) return `off for ${training.season}`
  if (post === 'trainerRequest' && !settings.trainerRequestEnabled) return OFF
  // Even for a training announced by hand: off, the bot posts nothing by itself
  if (post === 'attendanceReminder' && !(settings.postsEnabled && settings.reminderEnabled)) return OFF
  if (post === 'cancellationNotice' && !(settings.postsEnabled && settings.cancelNoticeEnabled)) return OFF
  return undefined
}
