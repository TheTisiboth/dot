import { type Training } from '#training/domain/calendar'
import * as templates from '#training/domain/templates'
import { type Attendance } from '#training/domain/attendance'
import { POSTS_OFF, type TrainingPost, skipReason } from '#training/domain/posts'
import type { TeamSettings } from '#config/env'
import { hoursBefore } from '#shared/time'
import { type TrainingMessages } from '#training/application/messages'

/** Who writes a preview: the LLM, or the template the bot falls back to. */
export type Writer = 'llm' | 'template'

/** The posts the LLM writes when it is on; the others are template-only. */
export const LLM_WRITTEN: readonly TrainingPost[] = ['announcement', 'trainerRequest', 'attendanceReminder']

// Both are only ever sent below the threshold
const sampleAttendance = ({ minAttendance }: Training): Attendance => ({ count: Math.floor(minAttendance / 2), threshold: minAttendance })

/** Why the scheduler would not send `post` for `training`: the rule the announcer and attendance checks follow. */
export const notSentReason = (post: TrainingPost, training: Training, settings: Pick<TeamSettings, 'attendance'>): string | undefined =>
  settings.attendance.postsEnabled ? skipReason(post, training, settings.attendance) : POSTS_OFF

/** A post as a training would get it; `sample` is the made-up attendance it shows, if it shows one. */
export interface Draft {
  text: string;
  sample?: Attendance;
}

/** `post` as `training` would get it, from the LLM or the template; nothing is sent. */
export const draft = async (post: TrainingPost, training: Training, writer: Writer, messages: TrainingMessages, settings: Pick<TeamSettings, 'attendance'>): Promise<Draft> => {
  const llm = writer === 'llm'
  // When the day-before run sends it, whenever it is previewed
  const sentAt = hoursBefore(training.startsAt, 24)
  switch (post) {
    case 'announcement': return { text: llm ? (await messages.announcement(training, sentAt)).html : templates.announcement(training, sentAt) }
    case 'keyRequest': return { text: templates.keyRequest(training, sentAt) }
    case 'trainerRequest': return { text: llm ? (await messages.trainerRequest(training, sentAt)).html : templates.trainerRequest(training, sentAt) }
    case 'attendanceReminder': {
      const sample = sampleAttendance(training)
      return { text: llm ? (await messages.attendanceReminder(training, sample)).html : templates.attendanceReminder(training, sample), sample }
    }
    case 'cancellationNotice': {
      const sample = sampleAttendance(training)
      return { text: templates.cancellationNotice(training, sample, settings.attendance.cancelHoursBefore), sample }
    }
  }
}
