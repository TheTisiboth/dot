import { type Training } from '#training/domain/season'
import * as templates from '#training/domain/templates'
import { type Attendance } from '#training/domain/templates'
import { type TrainingPost, skipReason } from '#training/domain/skips'
import type { BotConfig } from '#config/env'
import { type TrainingMessages } from './messages'

export type PreviewPart = TrainingPost
export type Writer = 'llm' | 'template'

// Both are only ever sent below the threshold
export const sampleAttendance = ({ minAttendance }: Training): Attendance => ({ count: Math.floor(minAttendance / 2), threshold: minAttendance })

/** Why the scheduler would not send `part` for `training`: the rule the announcer and attendance checks follow. */
export const notSentReason = (part: PreviewPart, training: Training, config: Pick<BotConfig, 'telegram'>): string | undefined =>
  skipReason(part, training, config.telegram.enableTrainerMessages)

/** `part` as `training` would get it, from the LLM or the template; nothing is sent. */
export const draft = async (part: PreviewPart, training: Training, writer: Writer, messages: TrainingMessages, config: Pick<BotConfig, 'attendance'>): Promise<string> => {
  const llm = writer === 'llm'
  switch (part) {
    case 'announcement': return llm ? await messages.announcement(training) : templates.announcement(training)
    case 'keyRequest': return templates.keyRequest()
    case 'trainerRequest': return llm ? await messages.trainerRequest(training) : templates.trainerRequest(training)
    case 'attendanceReminder': {
      const sample = sampleAttendance(training)
      return llm ? await messages.attendanceReminder(training, sample) : templates.attendanceReminder(training, sample)
    }
    case 'cancellationNotice': return templates.cancellationNotice(training, sampleAttendance(training), config.attendance.cancelHoursBefore)
  }
}
