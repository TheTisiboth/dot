import * as cron from 'node-cron'
import { type TrainingCalendar, type Training } from '#training/domain/calendar'
import { type AttendanceMonitor } from '#training/application/attendance'
import { type AnnounceReport, type Announcer } from '#training/application/announcer'
import { POST_NAMES } from '#training/application/messages'
import type { BotConfig } from '#config/env'
import { QUIZ_PART_NAMES, type RulesQuizService } from '#quiz/application/service'
import { log } from '#shared/logger'
import { type PartResult, describeReport, hasFailure } from '#shared/report'
import { DAY_MS, atTime } from '#shared/time'
import { EMOJIS } from '#shared/emojis'
import { formatClock, formatDateLocale, formatTime, getDayName } from '#shared/formatters'
import { type Messenger } from '#training/ports'

// Long enough for a network blip to pass, short enough that the team still reads the post the day before
const RETRY_DELAY_MS = 10 * 60_000

const DAY_BEFORE_PARTS = { ...POST_NAMES, ...QUIZ_PART_NAMES }
type DayBeforeReport = AnnounceReport & Record<keyof typeof QUIZ_PART_NAMES, PartResult>

interface ScheduleDeps {
  config: Pick<BotConfig, 'telegram'>;
  calendar: TrainingCalendar;
  announcer: Announcer;
  attendance: AttendanceMonitor;
  rulesQuiz: RulesQuizService;
  messenger: Messenger;
  /** The training rows' purge; never throws. */
  purgeTrainings: (now: Date) => Promise<void>;
  /** Records the attendance of the trainings started long enough ago; never throws. */
  recordAttendance: (now: Date) => Promise<void>;
  /** Reminds the team of the tournaments to apply for soon; never throws. */
  remindOfDeadlines: (now: Date) => Promise<void>;
  /** Brings the shared calendar up to date; never throws. */
  syncCalendar: (now: Date) => Promise<void>;
}

// Monday 04:30 in TZ: nothing else runs then
const PURGE_CRON = '30 4 * * 1'
// Not the practice times: a training is recorded a while after its start, which an admin can move
const ATTENDANCE_CRON = '0 * * * *'
// Not at startup too: a deployment at night would write to the team
const DEADLINE_CRON = '0 10 * * *'
// Often, rather than after each change: the panel, the commands and the settings all move trainings
const CALENDAR_CRON = '*/5 * * * *'

/** The running schedule: `practiceTimesChanged` registers the crons anew after a settings save or an added training. */
export interface Schedule {
  practiceTimesChanged: () => Promise<void>;
  stop: () => Promise<void>;
}

/** Registers a daily cron per practice time, and re-arms on startup what a restart would drop. */
export const startSchedule = ({ config, calendar, announcer, attendance, rulesQuiz, messenger, purgeTrainings, recordAttendance, remindOfDeadlines, syncCalendar }: ScheduleDeps): Schedule => {
  const toAdmin = messenger({ chatId: config.telegram.adminChatId })
  let retryTimer: NodeJS.Timeout | undefined

  const alertFailures = async (report: DayBeforeReport): Promise<void> => {
    if (!hasFailure(report)) return

    try {
      await toAdmin.plain(`${EMOJIS.WARNING} Some scheduled posts failed:\n\n${describeReport(report, DAY_BEFORE_PARTS, true)}`)
    } catch (error) {
      log.error('Alerting the admin chat', error)
    }
  }

  /** The cron job: skips a training already announced; a failed announcement is retried once, later; whatever still failed is reported to the admin chat. */
  const runScheduled = async (training: Training): Promise<void> => {
    clearTimeout(retryTimer)
    const parts = await announcer.announceOnce(training, new Date())
    // A failed announcement must not skip the quiz, which goes out even if training is cancelled
    const report = { ...parts, quiz: await rulesQuiz.sendScheduled(new Date()) }
    if (report.announcement.status !== 'failed') {
      await alertFailures(report)
      return
    }

    log.scheduler(`🔁 Announcement retry in ${RETRY_DELAY_MS / 60_000} min`)
    retryTimer = setTimeout(() => {
      void announcer.announceOnce(training, new Date()).then(parts => alertFailures({ ...parts, quiz: report.quiz }))
    }, RETRY_DELAY_MS)
  }

  const logNextAnnouncement = (): void => {
    const now = new Date()
    const { announcesAt, training } = calendar.nextAnnouncement(now)
    const daysUntil = Math.round((announcesAt.getTime() - now.getTime()) / DAY_MS)

    const dayAt = (date: Date): string => `${getDayName(date.getDay())}, ${formatDateLocale(date)} at ${formatClock(date)}`

    log.scheduler(`🔔 Next announcement: ${dayAt(announcesAt)} (in ${daysUntil} days)`)
    log.scheduler(`📅 For training: ${dayAt(training.startsAt)}`)
  }

  const practiceTasks = () => calendar.practiceTimes().map(practiceTime => {
    const time = formatTime(practiceTime)
    log.scheduler(`⏰ Registered daily announcement check at ${time}`)

    return cron.schedule(`${practiceTime.minute} ${practiceTime.hour} * * *`, async () => {
      const tomorrow = new Date()
      tomorrow.setDate(tomorrow.getDate() + 1)

      // The tick knows which training it is for: "the next one" can be an earlier one today
      const training = calendar.trainingStartingAt(atTime(tomorrow, practiceTime))
      if (training) {
        log.scheduler(`✅ Training tomorrow (${formatDateLocale(tomorrow)}) at ${time} - sending announcement`)
        await runScheduled(training)
      } else {
        log.scheduler(`⏭️  No training tomorrow (${formatDateLocale(tomorrow)}) at ${time} - skipping`)
      }
      logNextAnnouncement()
    })
  })

  let tasks = practiceTasks()
  const purge = cron.schedule(PURGE_CRON, async () => { await purgeTrainings(new Date()) })
  const recording = cron.schedule(ATTENDANCE_CRON, async () => { await recordAttendance(new Date()) })
  const reminding = cron.schedule(DEADLINE_CRON, async () => { await remindOfDeadlines(new Date()) })
  const syncing = cron.schedule(CALENDAR_CRON, async () => { await syncCalendar(new Date()) }, { noOverlap: true })

  // Re-arm on startup: a restart must not silently drop an attendance check or a quiz answer
  void attendance.armNextChecks(new Date())
  void rulesQuiz.armAnswer(new Date())
  // Also at startup: a run missed while the bot was down
  void recordAttendance(new Date()).then(() => purgeTrainings(new Date()))
  void syncCalendar(new Date())
  logNextAnnouncement()

  return {
    practiceTimesChanged: async () => {
      // Swapped before the wait: two changes at once would otherwise leave a set running twice
      const replaced = tasks
      tasks = practiceTasks()
      await Promise.all(replaced.map(task => task.destroy()))
      logNextAnnouncement()
    },
    stop: async () => {
      clearTimeout(retryTimer)
      await Promise.all([...tasks, purge, recording, reminding, syncing].map(task => task.destroy()))
    }
  }
}
