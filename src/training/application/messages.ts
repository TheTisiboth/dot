import { type Training } from '#training/domain/calendar'
import { MARKERS } from '#training/domain/markers'
import { escapeHtml, locationLink } from '#shared/html'
import { type TextWriter } from '#training/ports'
import * as prompts from '#training/domain/prompts'
import * as templates from '#training/domain/templates'
import { type Attendance } from '#training/domain/attendance'
import { type TrainingPost } from '#training/domain/posts'

export type TrainingMessages = ReturnType<typeof trainingMessages>

/** Each post's name in logs, replies and reports, in the order a training gets them. */
export const POST_NAMES: Record<TrainingPost, string> = {
  announcement: 'Announcement',
  keyRequest: 'Key request',
  trainerRequest: 'Trainer request',
  attendanceReminder: 'Attendance reminder',
  cancellationNotice: 'Cancellation notice'
}

/** LLM text is untrusted: escaped whole, then the location name is linked. */
const toHtml = (message: string, training: Training): string =>
  escapeHtml(message).replaceAll(escapeHtml(training.location.name), locationLink(training.location))

/** The messages the LLM may write: its text when it answers, the template otherwise. */
export const trainingMessages = (writer: TextWriter) => {
  const write = async (label: string, prompt: string, training: Training): Promise<string | null> => {
    const text = await writer.write(label, prompt)
    return text === null ? null : toHtml(text, training)
  }

  return {
    announcement: async (training: Training): Promise<string> =>
      await write('Announcement', prompts.announcement(training), training) ?? templates.announcement(training),

    trainerRequest: async (training: Training): Promise<string> =>
      await write('Trainer request', prompts.trainerRequest(training), training) ?? templates.trainerRequest(training),

    async attendanceReminder(training: Training, attendance: Attendance): Promise<string> {
      const message = await write('Attendance reminder', prompts.attendanceReminder(training, attendance), training)
      if (message === null) return templates.attendanceReminder(training, attendance)

      // The marker must never depend on the LLM: it is how we recognise our own attendance reminder in chat history
      return message.startsWith(MARKERS.ATTENDANCE_REMINDER) ? message : `${MARKERS.ATTENDANCE_REMINDER} ${message}`
    }
  }
}
