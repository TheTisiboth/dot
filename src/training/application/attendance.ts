import { type TrainingCalendar, type Training } from '#training/domain/calendar'
import { POST_NAMES, type TrainingMessages } from './messages'
import * as templates from '#training/domain/templates'
import type { BotConfig, Settings } from '#config/env'
import { withTimeout } from '#shared/async'
import { log } from '#shared/logger'
import { hoursBefore } from '#shared/time'
import { formatDateTimeLocale } from '#shared/formatters'
import { type Attendance, type CheckName, type CheckStatuses, checkSkipReason, planChecks } from '#training/domain/attendance'
import { type ChatPoster, type Messenger, type Timer, type TrainingHistory, type TrainingStore } from '#training/ports'
import { recordSent } from './record'

// A command reply waits for it: past this, the reply goes out without the count
export const LIVE_COUNT_TIMEOUT_MS = 5_000

/** The 👍 count of a training's announcement, read now. */
interface AttendanceCount extends Attendance {
  announcementId: number
  training: Training
}

/** What the team chat history says of the next training: its 👍 count, or why there is none. */
export type LiveCount = AttendanceCount | 'no announcement' | 'unreadable'

/** What a due check does past its skip rules: look for the post a restart may already have sent, else send its own. */
interface CheckSteps {
  sentAlready: (count: AttendanceCount) => Promise<boolean>;
  send: (count: AttendanceCount, now: Date) => Promise<void>;
}

/** The attendance reminder and the cancellation notice, read off the announcement's 👍 count. */
export class AttendanceMonitor {
  private readonly config: Pick<BotConfig, 'telegram'>
  private readonly settings: Settings
  private readonly calendar: TrainingCalendar
  private readonly messages: TrainingMessages
  private readonly history: TrainingHistory
  private readonly toTeam: ChatPoster
  private readonly toTrainers: ChatPoster
  private readonly timer: Timer
  private readonly store: Pick<TrainingStore, 'recordSent'>

  // Keyed by the training's regular start: consecutive days can have two trainings announced at once, and an override keeps the key
  private readonly posts = new Map<number, number>()
  private readonly timers = new Map<number, Array<() => void>>()
  private readonly statuses = new Map<number, CheckStatuses>()

  private readonly steps: Record<CheckName, CheckSteps> = {
    attendanceReminder: {
      sentAlready: ({ announcementId }) => this.history.hasAttendanceReminder(this.config.telegram.teamChat, announcementId),
      send: async ({ training, announcementId, count, threshold }, now) => {
        const { html, template } = await this.messages.attendanceReminder(training, { count, threshold })
        const messageId = await this.toTeam.text(html, { replyTo: announcementId, fallback: template })
        log.scheduler(`📣 Attendance reminder sent to team (${count}/${threshold})`)
        await recordSent(this.store, this.config.telegram.teamChat, { trainingAt: training.scheduledAt, post: 'attendanceReminder', messageId, sentAt: now })
      }
    },
    cancellationNotice: {
      sentAlready: ({ training }) =>
        this.history.hasCancellationNotice(this.config.telegram.trainerChat, hoursBefore(training.startsAt, this.settings().attendance.cancelHoursBefore + 1)),
      send: async ({ training, count, threshold }, now) => {
        const messageId = await this.toTrainers.text(templates.cancellationNotice(training, { count, threshold }, this.settings().attendance.cancelHoursBefore))
        log.scheduler(`❌ Cancellation notice sent to trainers (${count}/${threshold})`)
        await recordSent(this.store, this.config.telegram.trainerChat, { trainingAt: training.scheduledAt, post: 'cancellationNotice', messageId, sentAt: now })
      }
    }
  }

  constructor(config: Pick<BotConfig, 'telegram'>, settings: Settings, calendar: TrainingCalendar, messages: TrainingMessages, history: TrainingHistory, messenger: Messenger, timer: Timer, store: Pick<TrainingStore, 'recordSent'>) {
    this.config = config
    this.settings = settings
    this.calendar = calendar
    this.messages = messages
    this.history = history
    this.toTeam = messenger(config.telegram.teamChat)
    this.toTrainers = messenger(config.telegram.trainerChat)
    this.timer = timer
    this.store = store
  }

  /** The announcement just posted: its 👍 reactions are the attendance count. */
  track(training: Training, messageId: number, now: Date): void {
    this.forgetStarted(now)
    this.posts.set(training.scheduledAt.getTime(), messageId)
    this.arm(training, now)
  }

  /**
   * After an admin changed `training`: its checks re-armed from its new start, or disarmed when cancelled.
   * Resolves to its announcement when one went out, so the team can be told.
   */
  async retrack(training: Training, now: Date): Promise<number | undefined> {
    const key = training.scheduledAt.getTime()
    const announcementId = this.posts.get(key) ?? await this.history.findAnnouncement(this.config.telegram.teamChat, training.scheduledAt)
    if (announcementId !== undefined) this.posts.set(key, announcementId)
    // Checks armed at startup for a training not announced yet would otherwise fire with its old start
    if (announcementId !== undefined || this.timers.has(key)) this.arm(training, now)
    return announcementId
  }

  /** On startup and after a settings save: drops every pending check, then arms the next training's from the current settings. */
  armNextChecks(now: Date): void {
    this.stop()
    this.arm(this.calendar.nextTraining(now), now)
  }

  private forgetStarted(now: Date): void {
    for (const byTraining of [this.posts, this.timers, this.statuses]) {
      for (const startsAt of byTraining.keys()) if (startsAt < now.getTime()) byTraining.delete(startsAt)
    }
  }

  /**
   * Arms one-shot timers for the attendance checks of `training`, replacing any it had.
   * A boundary that already passed fires immediately (catch-up); the history check keeps that from double-posting.
   */
  private arm(training: Training, now: Date): void {
    const key = training.scheduledAt.getTime()
    this.timers.get(key)?.forEach(cancel => { cancel() })
    this.timers.delete(key)

    const plan = planChecks(training, this.settings().attendance, now)
    if (training.cancelled) {
      log.scheduler('⏭️  Attendance checks skipped - training cancelled')
      this.statuses.set(key, plan)
      return
    }

    const statuses: CheckStatuses = {}
    this.statuses.set(key, statuses)
    this.timers.set(key, (['attendanceReminder', 'cancellationNotice'] as const).flatMap(name => {
      const status = plan[name]
      const label = POST_NAMES[name]
      statuses[name] = status
      if (status.state === 'skipped') {
        log.scheduler(`⏭️  ${label} skipped - ${status.reason}`)
        return []
      }

      log.scheduler(`⏰ ${label} armed for ${status.at <= now ? 'now (catch-up)' : formatDateTimeLocale(status.at)}`)
      return [this.timer(status.at, firedAt => {
        statuses[name] = { state: 'fired', at: firedAt }
        void this.runCheck(name, training, firedAt)
      })]
    }))
  }

  /** Disarms every pending check. */
  stop(): void {
    this.timers.forEach(cancels => { cancels.forEach(cancel => { cancel() }) })
    this.timers.clear()
    this.statuses.clear()
  }

  /** Where the checks of `training` stand, as armed by this process. */
  checksOf(training: Training): CheckStatuses {
    return { ...this.statuses.get(training.scheduledAt.getTime()) }
  }

  /** The announcement of `training` this process posted or found, without reading the history. */
  announcementOf(training: Training): number | undefined {
    return this.posts.get(training.scheduledAt.getTime())
  }

  /** Whether `training` has an announcement to count: not cancelled, nor still waiting for its announcement. */
  isCountable(training: Training, now: Date): boolean {
    const announcementToCome = this.announcementOf(training) === undefined
      && this.calendar.nextAnnouncement(now).training.scheduledAt.getTime() === training.scheduledAt.getTime()
    return !training.cancelled && !announcementToCome
  }

  /** The next training's count, for the /attendance admin command. */
  async countNext(now: Date): Promise<AttendanceCount | undefined> {
    return await this.readAttendance(this.calendar.nextTraining(now))
  }

  /** The next training's count for a command reply; never throws. Pass `readable` false when MTProto is down: a read would hold the reply for its connect timeout. */
  async liveCount(readable: boolean, now: Date): Promise<LiveCount> {
    if (!readable) return 'unreadable'
    try {
      return await withTimeout(this.countNext(now), LIVE_COUNT_TIMEOUT_MS, `Live attendance not read within ${LIVE_COUNT_TIMEOUT_MS / 1000}s`) ?? 'no announcement'
    } catch (error) {
      log.error('Reading the live attendance', error)
      return 'unreadable'
    }
  }

  /**
   * Reads the live 👍 count off the training post.
   * Undefined when the post cannot be found, so a missing post never cancels a training.
   */
  private async readAttendance(training: Training): Promise<AttendanceCount | undefined> {
    const trainingAt = training.scheduledAt
    const { teamChat } = this.config.telegram

    const announcementId = this.posts.get(trainingAt.getTime()) ?? await this.history.findAnnouncement(teamChat, trainingAt)
    if (announcementId === undefined) {
      log.warn('Attendance', 'Training post not found - skipping check')
      return undefined
    }
    this.posts.set(trainingAt.getTime(), announcementId)

    const count = await this.history.getThumbsUpCount(teamChat, announcementId)
    const threshold = training.minAttendance

    log.scheduler(`👍 Attendance: ${count}/${threshold} for training at ${formatDateTimeLocale(training.startsAt)}`)

    return { announcementId, count, threshold, training }
  }

  /** A due check: reads the count, then sends its post unless the count, the training or the history says not to. */
  private async runCheck(name: CheckName, training: Training, now: Date): Promise<void> {
    const label = POST_NAMES[name]
    try {
      const count = await this.readAttendance(training)
      if (!count) return

      const reason = checkSkipReason(name, training, count, this.settings().enableTrainerMessages)
      if (reason) {
        log.scheduler(`⏭️  ${label} skipped - ${reason}`)
        return
      }

      if (await this.steps[name].sentAlready(count)) {
        log.scheduler(`⏭️  ${label} already sent - skipping`)
        return
      }

      await this.steps[name].send(count, now)
    } catch (error) {
      log.error(`Sending ${label.toLowerCase()}`, error)
    }
  }
}
