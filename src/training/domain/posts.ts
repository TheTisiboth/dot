import { type Training } from './calendar'

/** The messages a training gets. */
export type TrainingPost = 'announcement' | 'keyRequest' | 'trainerRequest' | 'attendanceReminder' | 'cancellationNotice'

/** Why `post` is not sent for `training`, or undefined when it is: what is sent and what is previewed both ask here. */
export const skipReason = (post: TrainingPost, training: Training, trainerMessages: boolean): string | undefined => {
  if (training.cancelled) return 'training cancelled'
  if (post === 'trainerRequest' && training.title !== undefined) return 'not a training'
  if (post === 'keyRequest' && !training.keyRequestEnabled) return `off for ${training.season}`
  if ((post === 'trainerRequest' || post === 'cancellationNotice') && !trainerMessages) return 'trainer requests off'
  return undefined
}
