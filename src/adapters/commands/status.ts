import { type TrainingCalendar, type Training } from '#training/domain/calendar'
import { type AttendanceMonitor, type LiveCount } from '#training/application/attendance'
import { POST_NAMES } from '#training/application/messages'
import { type CheckStatus, type CheckStatuses } from '#training/domain/attendance'
import { type RulesQuizService } from '#quiz/application/service'
import { type QuizMode } from '#quiz/domain/question'
import { type NextTraining } from '#quiz/ports'
import type { BotConfig, Settings, TeamSettings } from '#config/env'
import { EMOJIS } from '#shared/emojis'
import { capitalize, formatClock, formatDay } from '#shared/formatters'
import { locationLink } from '#shared/html'
import { type ChatTarget, messageLink } from '#shared/chat'
import { type Command } from './registry'

// The /health probes' shape, declared here: adapters never import each other
interface Check { status: 'ok' | 'disabled' | 'down' }
export type Dependencies = () => Promise<Record<string, Check>>

interface StatusDeps {
  config: Pick<BotConfig, 'telegram' | 'database'>;
  settings: Settings;
  calendar: TrainingCalendar;
  attendance: Pick<AttendanceMonitor, 'liveCount' | 'checksOf' | 'announcementOf'>;
  rulesQuiz: Pick<RulesQuizService, 'answerDue'>;
  nextTraining: NextTraining;
  /** The `/health` probes. */
  dependencies: Dependencies;
  startedAt: Date;
  version: string;
}

interface Snapshot {
  training: Training;
  nextAnnouncement: ReturnType<TrainingCalendar['nextAnnouncement']>;
  announcementId?: number;
  count: LiveCount;
  checks: CheckStatuses;
  quizMode: QuizMode;
  answerDue: ReturnType<RulesQuizService['answerDue']>;
  dependencies: Record<string, Check>;
}

const DEPENDENCY_NAMES: Record<string, string> = { telegram: 'Telegram', database: 'Database', reactions: 'Reactions (bot admin of the team chat)', mtproto: 'MTProto', ollama: 'LLM' }
const DEPENDENCY_STATES: Record<Check['status'], string> = { ok: `${EMOJIS.CHECK_MARK} ok`, down: `${EMOJIS.CROSS_MARK} down`, disabled: 'off' }
const MINUTES_PER_DAY = 24 * 60

const when = (date: Date): string => `${formatDay(date)} at ${formatClock(date)}`

const uptime = (startedAt: Date, now: Date): string => {
  const minutes = Math.floor((now.getTime() - startedAt.getTime()) / 60_000)
  return `${Math.floor(minutes / MINUTES_PER_DAY)}d ${Math.floor((minutes % MINUTES_PER_DAY) / 60)}h ${minutes % 60}m`
}

const checkLine = (status: CheckStatus | undefined): string => {
  if (!status) return 'armed once the announcement is posted'
  switch (status.state) {
    case 'armed': return `armed for ${when(status.at)}`
    case 'fired': return `ran ${when(status.at)}`
    case 'skipped': return `skipped: ${status.reason}`
  }
}

const trainingSection = ({ startsAt, location, season, cancelled }: Training): string =>
  `${EMOJIS.RUNNER} <b>Next training</b>
${when(startsAt)}, ${locationLink(location)}
${capitalize(season)} season${cancelled ? ` · ${EMOJIS.CROSS_MARK} <b>Cancelled</b>` : ''}`

const announcementLine = ({ training, nextAnnouncement, announcementId, count }: Snapshot, chat: ChatTarget): string => {
  if (announcementId !== undefined) return `Posted: ${messageLink(chat, announcementId)}`
  if (nextAnnouncement.training.startsAt.getTime() === training.startsAt.getTime()) return `Due ${when(nextAnnouncement.announcesAt)}`
  return count === 'unreadable' ? 'Can\'t tell: the team chat can\'t be read' : `${EMOJIS.WARNING} Not found in the team chat`
}

const countLine = (count: LiveCount): string => {
  if (count === 'unreadable') return 'Players in: can\'t tell, the team chat can\'t be read'
  if (count === 'no announcement') return 'Players in: nothing to count yet'
  return `Players in: <b>${count.count}</b> / ${count.threshold}`
}

const quizSection = (config: TeamSettings['rulesQuiz'], mode: QuizMode, answerDue: Snapshot['answerDue']): string => {
  if (!config.enabled) return '<b>Rules quiz</b>: off'
  const answer = answerDue ? `Answer to <code>${answerDue.questionId}</code> due ${when(answerDue.at)}` : 'No answer pending'
  return `<b>Rules quiz</b>: on, ${mode} questions\n${answer}`
}

const dependencyLines = (dependencies: Record<string, Check>): string =>
  Object.entries(dependencies).map(([name, { status }]) => `${DEPENDENCY_NAMES[name] ?? name}: ${DEPENDENCY_STATES[status]}`).join('\n')

/** The /status reply: a pure rendering of what the services hold at `now`. */
const statusText = (snapshot: Snapshot, { config, settings, startedAt, version }: Pick<StatusDeps, 'config' | 'settings' | 'startedAt' | 'version'>, now: Date): string => `${EMOJIS.ROBOT} <b>Status</b>

${trainingSection(snapshot.training)}

${EMOJIS.MEGAPHONE} <b>Announcement</b>
${announcementLine(snapshot, config.telegram.teamChat)}
${countLine(snapshot.count)}
${POST_NAMES.attendanceReminder}: ${checkLine(snapshot.checks.attendanceReminder)}
${POST_NAMES.cancellationNotice}: ${checkLine(snapshot.checks.cancellationNotice)}

${quizSection(settings().rulesQuiz, snapshot.quizMode, snapshot.answerDue)}

<b>Dependencies</b>
${dependencyLines(snapshot.dependencies)}
History read from: ${config.database.primary ? 'the database, MTProto in shadow' : 'MTProto, the database in shadow'}

${EMOJIS.CLOCK} dot ${version}, up ${uptime(startedAt, now)}`

/** Admin command: what the bot will do next, read from the services; it changes nothing. */
export const statusCommand = ({ config, settings, calendar, attendance, rulesQuiz, nextTraining, dependencies, startedAt, version }: StatusDeps): Command => ({
  name: 'status',
  description: 'Show what the bot will do next',
  adminOnly: true,
  run: async ({ reply }) => {
    const now = new Date()
    const training = calendar.nextTraining(now)
    const checks = await dependencies()
    const count = await attendance.liveCount(checks.mtproto?.status === 'ok', now)

    const snapshot: Snapshot = {
      training,
      nextAnnouncement: calendar.nextAnnouncement(now),
      announcementId: typeof count === 'object' ? count.announcementId : attendance.announcementOf(training),
      count,
      checks: attendance.checksOf(training),
      quizMode: nextTraining.mode(),
      answerDue: rulesQuiz.answerDue(),
      dependencies: checks
    }
    await reply.text(statusText(snapshot, { config, settings, startedAt, version }, now))
  }
})
