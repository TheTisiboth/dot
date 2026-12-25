import type { InlineKeyboardMarkup } from 'grammy/types'
import { type TrainingCalendar, type Training } from '#training/domain/calendar'
import { POST_NAMES, type TrainingMessages } from '#training/application/messages'
import { LLM_WRITTEN, type Writer, draft, notSentReason } from '#training/application/preview'
import { type Announcer } from '#training/application/announcer'
import { type CheckStatus } from '#training/domain/attendance'
import { type TrainingPost } from '#training/domain/posts'
import { QUIZ_PART_NAMES, type RulesQuizService } from '#quiz/application/service'
import { describeReport, hasFailure } from '#shared/report'
import { type AttendanceMonitor } from '#training/application/attendance'
import type { Settings } from '#config/env'
import { EMOJIS } from '#shared/emojis'
import { formatClock, formatDate, formatDayTime } from '#shared/formatters'
import { type Command } from '#adapters/commands/registry'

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
        await reply.plain(`${EMOJIS.CHECK_MARK} Announcement posted. The day-before run will not post it again, only the key and trainer requests if still to come.`)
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
        const checks = attendance.plannedChecks(training, new Date())
        const planned = (check: CheckStatus) => check.state === 'armed' ? formatDayTime(check.at) : 'not sent'

        await reply.text(`${EMOJIS.THUMBS_UP} <b>Attendance</b>

${status}: <b>${count}</b> / <b>${threshold}</b>

${EMOJIS.CALENDAR} Training: ${formatDate(training.startsAt)} at ${formatClock(training.startsAt)}
${EMOJIS.MEMO} Announcement id: <code>${announcementId}</code>
${EMOJIS.CLOCK} Reminder: ${planned(checks.attendanceReminder)}, cancellation notice: ${planned(checks.cancellationNotice)}`)
      }
    }
  ]
}
