import type { InlineKeyboardMarkup } from 'grammy/types'
import { type TrainingCalendar, type Training } from '#training/domain/calendar'
import { POST_NAMES, type TrainingMessages } from '#training/application/messages'
import { LLM_WRITTEN, type Writer, draft, notSentReason } from '#training/application/preview'
import { type Announcer } from '#training/application/announcer'
import { type TrainingPost } from '#training/domain/posts'
import { QUIZ_PART_NAMES, type RulesQuizService } from '#quiz/application/service'
import { describeReport, hasFailure } from '#shared/report'
import { type AttendanceMonitor } from '#training/application/attendance'
import { type AttendanceBackfill } from '#training/application/backfillAttendance'
import type { Settings } from '#config/env'
import { EMOJIS } from '#shared/emojis'
import { formatClock, formatDate } from '#shared/formatters'
import { type Command } from './registry'

const WRITING = `${EMOJIS.ROBOT} Writing it with the LLM...`

interface TrainingCommandsDeps {
  settings: Settings;
  calendar: TrainingCalendar;
  messages: TrainingMessages;
  announcer: Announcer;
  rulesQuiz: Pick<RulesQuizService, 'sendScheduled'>;
  attendance: AttendanceMonitor;
  /** Offers the LLM / template toggle. */
  llmEnabled: () => boolean;
}

const BUTTON_LABELS = { all: 'Everything', ...POST_NAMES }
const PREVIEWS = Object.keys(POST_NAMES) as TrainingPost[]
/** What the day-before run posts, in its order. */
const SCHEDULED_RUN: TrainingPost[] = ['announcement', 'keyRequest', 'trainerRequest']

const MENU_TEXT = `${EMOJIS.MEMO} <b>Preview</b>

Tap a message to see it as the next training would get it. Previews stay in this chat.`

/** Callback data `preview:<post|all|mode>:<writer>`: the writer lives in the buttons, so a restart loses nothing. */
const menuFor = (llmEnabled: boolean) => (writer: Writer): InlineKeyboardMarkup => {
  const button = (target: keyof typeof BUTTON_LABELS) => ({ text: BUTTON_LABELS[target], callback_data: `preview:${target}:${writer}` })
  const other: Writer = writer === 'llm' ? 'template' : 'llm'
  return {
    inline_keyboard: [
      [button('all')],
      [button('announcement'), button('keyRequest'), button('trainerRequest')],
      [button('attendanceReminder'), button('cancellationNotice')],
      ...(llmEnabled ? [[{ text: writer === 'llm' ? `${EMOJIS.ROBOT} LLM · tap for template` : `${EMOJIS.MEMO} Template · tap for LLM`, callback_data: `preview:mode:${other}` }]] : [])
    ]
  }
}

/** Admin commands to preview and send the training messages before the scheduler does. */
export const trainingCommands = ({ settings, calendar, messages, announcer, rulesQuiz, attendance, llmEnabled }: TrainingCommandsDeps): Command[] => {
  const menu = (writer: Writer) => menuFor(llmEnabled())(writer)

  const preview = async (post: TrainingPost, training: Training, writer: Writer, reason: string | undefined): Promise<string> => {
    const { text, sample } = await draft(post, training, writer, messages, settings())
    const sampleNote = sample ? ` (sample: ${sample.count} of ${sample.threshold} in)` : ''
    const status = reason ? `\n\n⏭️ Not sent: ${reason}.` : ''
    return `<b>${POST_NAMES[post]} preview</b>${sampleNote}\n\n${text}${status}`
  }

  return [
    {
      name: 'preview',
      description: 'Preview what the next training gets',
      adminOnly: true,
      run: async ({ reply }) => {
        await reply.text(MENU_TEXT, { buttons: menu(llmEnabled() ? 'llm' : 'template') })
      },
      onButton: async ({ data, reply, setButtons }) => {
        const [target = '', writer] = data.split(':')
        if (writer !== 'llm' && writer !== 'template') throw new Error(`Unknown preview button: ${data}`)
        if (target === 'mode') {
          await setButtons(menu(writer))
          return
        }

        const posts = target === 'all' ? SCHEDULED_RUN : PREVIEWS.filter(post => post === target)
        if (posts.length === 0) throw new Error(`Unknown preview button: ${data}`)

        const training = calendar.nextTraining(new Date())
        if (writer === 'llm' && posts.some(post => LLM_WRITTEN.includes(post))) await reply.plain(WRITING)
        for (const post of posts) {
          const reason = notSentReason(post, training, settings())
          if (target === 'all' && reason) await reply.plain(`⏭️ ${POST_NAMES[post]}: ${reason}`)
          else await reply.text(await preview(post, training, writer, reason))
        }
        if (target === 'all') await reply.plain(`${EMOJIS.CHECK_MARK} That's everything for the team and trainers. /quiz_preview shows the quiz question.`)
      }
    },
    {
      name: 'send_to_team',
      description: 'Post the announcement to the team chat',
      adminOnly: true,
      run: async ({ reply }) => {
        await reply.plain(`${EMOJIS.ROBOT} Posting the announcement to the team chat...`)
        const now = new Date()
        await announcer.postAnnouncement(calendar.nextTraining(now), now)
        await reply.plain(`${EMOJIS.CHECK_MARK} Announcement posted. The day-before run skips an announced training: no key or trainer request will follow.`)
      }
    },
    {
      name: 'send_to_all',
      description: 'Post the announcement, requests and quiz question now',
      adminOnly: true,
      run: async ({ reply }) => {
        await reply.plain(`${EMOJIS.ROBOT} Posting to the team, trainer and rules chats...`)
        const now = new Date()
        // A failed announcement must not skip the quiz, which goes out even if training is cancelled
        const report = { ...await announcer.announce(calendar.nextTraining(now), now), quiz: await rulesQuiz.sendScheduled(new Date()) }
        const header = hasFailure(report) ? `${EMOJIS.WARNING} Some posts failed:` : `${EMOJIS.CHECK_MARK} Done:`
        await reply.plain(`${header}\n\n${describeReport(report, { ...POST_NAMES, ...QUIZ_PART_NAMES })}`)
      }
    },
    {
      name: 'attendance',
      description: 'Show how many players are in so far',
      adminOnly: true,
      run: async ({ reply }) => {
        const check = await attendance.countNext(new Date())
        if (!check) {
          await reply.plain(`${EMOJIS.WARNING} No announcement for the next training yet: nothing to count.`)
          return
        }

        const { count, threshold, announcementId, training } = check
        const status = count >= threshold ? `${EMOJIS.CHECK_MARK} Enough players` : `${EMOJIS.WARNING} Not enough yet`
        const { reminderHoursBefore, cancelHoursBefore } = settings().attendance

        await reply.text(`${EMOJIS.THUMBS_UP} <b>Attendance</b>

${status}: <b>${count}</b> / <b>${threshold}</b>

${EMOJIS.CALENDAR} Training: ${formatDate(training.startsAt)} at ${formatClock(training.startsAt)}
${EMOJIS.MEMO} Announcement id: <code>${announcementId}</code>
${EMOJIS.CLOCK} Reminder ${reminderHoursBefore}h before, cancellation notice ${cancelHoursBefore}h before`)
      }
    }
  ]
}

/** Reads who was in back from the team chat, for the trainings announced before the bot kept the 👍. */
export const attendanceBackfillCommand = (backfill: AttendanceBackfill): Command => ({
  name: 'attendance_backfill',
  description: 'Read who was in at past trainings back from the team chat',
  adminOnly: true,
  run: async ({ reply }) => {
    await reply.plain('Reading the past announcements back: about a second each.')
    const { filled, failed, notFound } = await backfill(new Date())
    const total = filled + failed + notFound
    await reply.plain(total === 0
      ? `${EMOJIS.CHECK_MARK} Nothing to fill in: every training kept has its ${EMOJIS.THUMBS_UP}.`
      : [
          `${failed === 0 ? EMOJIS.CHECK_MARK : EMOJIS.WARNING} Filled in: ${filled} of ${total} trainings.`,
          ...failed ? [`Failed: ${failed}. The log has the details, /attendance_backfill tries them again.`] : [],
          ...notFound ? [`No announcement left in the team chat: ${notFound}.`] : []
        ].join('\n'))
  }
})
