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

/** A message the LLM may write: its text, or the template when it is off or fails, and the template to send instead when Telegram cannot parse the text. */
export interface Written {
  html: string;
  template: string;
}

/** The messages the LLM may write, each with its template. */
export const trainingMessages = (writer: TextWriter) => {
  const write = async (label: string, prompt: string, training: Training, template: string): Promise<Written> => {
    // The prompts speak of a training: one with its own title gets the template
    const text = training.title === undefined ? await writer.write(label, prompt) : null
    return { html: text === null ? template : toHtml(text, training), template }
  }

  return {
    announcement: (training: Training, now: Date): Promise<Written> =>
      write('Announcement', prompts.announcement(training, now), training, templates.announcement(training, now)),

    trainerRequest: (training: Training, now: Date): Promise<Written> =>
      write('Trainer request', prompts.trainerRequest(training, now), training, templates.trainerRequest(training, now)),

    async attendanceReminder(training: Training, attendance: Attendance): Promise<Written> {
      const message = await write('Attendance reminder', prompts.attendanceReminder(training, attendance), training, templates.attendanceReminder(training, attendance))

      // The marker must never depend on the LLM, which does not always follow the prompt's emojis
      return message.html.startsWith(MARKERS.ATTENDANCE_REMINDER) ? message : { ...message, html: `${MARKERS.ATTENDANCE_REMINDER} ${message.html}` }
    }
  }
}
