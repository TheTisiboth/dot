import { type TrainingCalendar, type Training } from '#training/domain/calendar'
import { POST_NAMES, type TrainingMessages } from './messages'
import * as templates from '#training/domain/templates'
import type { BotConfig, Settings } from '#config/env'
import { withTimeout } from '#shared/async'
import { log } from '#shared/logger'
import { DAY_MS, hoursBefore } from '#shared/time'
import { formatDateTimeLocale } from '#shared/formatters'
import { type Attendance, type CheckName, type CheckStatuses, checkSkipReason, planChecks } from '#training/domain/attendance'
import { type ChatPoster, type Messenger, type Timer, type TrainingHistory, type TrainingStore } from '#training/ports'
import { recordSent } from './record'
import { trainingsAhead } from './status'

// A command reply waits for it: past this, the reply goes out without the count
export const LIVE_COUNT_TIMEOUT_MS = 5_000

// As far as the Trainings page announces
const ANNOUNCEABLE_WEEKS = 8

/** The 👍 count of a training's announcement, read now. */
interface AttendanceCount extends Attendance {
  announcementId: number
  training: Training
}

/** What the team chat history says of a training: its 👍 count, or why there is none. */
export type LiveCount = AttendanceCount | 'no announcement' | 'unreadable'

/** What a due check does past its skip rules: look for the post a restart may already have sent, else send its own. */
interface CheckSteps {
  sentAlready: (count: AttendanceCount) => Promise<boolean>;
  send: (count: AttendanceCount, now: Date) => Promise<void>;
}

export interface AttendanceDeps {
  config: Pick<BotConfig, 'telegram'>;
  settings: Settings;
  calendar: TrainingCalendar;
  messages: TrainingMessages;
  history: TrainingHistory;
  /** The same answers from the store the bot relies on alone: someone waits for them. */
  liveHistory: Pick<TrainingHistory, 'findAnnouncement' | 'getThumbsUpCount'>;
  messenger: Messenger;
  timer: Timer;
  store: Pick<TrainingStore, 'recordSent'> & Pick<TrainingHistory, 'findAnnouncement'>;
}

/** The attendance reminder and the cancellation notice, read off the announcement's 👍 count. */
export class AttendanceMonitor {
  private readonly deps: AttendanceDeps
  private readonly toTeam: ChatPoster
  private readonly toTrainers: ChatPoster

  // Keyed by the training's regular start: consecutive days can have two trainings announced at once, and an override keeps the key
  private readonly posts = new Map<number, number>()
  private readonly timers = new Map<number, Array<() => void>>()
  private readonly statuses = new Map<number, CheckStatuses>()

  private readonly steps: Record<CheckName, CheckSteps> = {
    attendanceReminder: {
      sentAlready: ({ announcementId }) => this.deps.history.hasAttendanceReminder(this.deps.config.telegram.teamChat, announcementId),
      send: async ({ training, announcementId, count, threshold }, now) => {
        const { html, template } = await this.deps.messages.attendanceReminder(training, { count, threshold })
        const messageId = await this.toTeam.text(html, { replyTo: announcementId, fallback: template })
        log.scheduler(`📣 Attendance reminder sent to team (${count}/${threshold})`)
        await recordSent(this.deps.store, this.deps.config.telegram.teamChat, { trainingAt: training.scheduledAt, post: 'attendanceReminder', messageId, sentAt: now })
      }
    },
    cancellationNotice: {
      sentAlready: ({ training }) =>
        this.deps.history.hasCancellationNotice(this.deps.config.telegram.trainerChat, hoursBefore(training.startsAt, this.deps.settings().attendance.cancelHoursBefore + 1)),
      send: async ({ training, count, threshold }, now) => {
        const messageId = await this.toTrainers.text(templates.cancellationNotice(training, { count, threshold }, this.deps.settings().attendance.cancelHoursBefore))
        log.scheduler(`❌ Cancellation notice sent to trainers (${count}/${threshold})`)
        await recordSent(this.deps.store, this.deps.config.telegram.trainerChat, { trainingAt: training.scheduledAt, post: 'cancellationNotice', messageId, sentAt: now })
      }
    }
  }

  constructor(deps: AttendanceDeps) {
    this.deps = deps
    this.toTeam = deps.messenger(deps.config.telegram.teamChat)
    this.toTrainers = deps.messenger(deps.config.telegram.trainerChat)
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
    // Armed already: again before the read, which can fail, or they would fire with the old start
    const armed = this.timers.has(training.scheduledAt.getTime())
    if (armed) this.arm(training, now)
    const announcementId = await this.findAnnouncement(training, this.deps.liveHistory)
    if (announcementId !== undefined && !armed) this.arm(training, now)
    return announcementId
  }

  /** On startup and after a settings save: drops every pending check, then arms those of the next training and of every one announced. Never throws. */
  async armNextChecks(now: Date): Promise<void> {
    this.stop()
    const { calendar } = this.deps
    const [next, second] = calendar.upcoming(now, 2)
    this.arm(next, now)
    // Trainings on consecutive days: its announcement, which arms its checks, does not come again
    if (second.scheduledAt < calendar.nextAnnouncement(now).training.scheduledAt) this.arm(second, now)
    try {
      for (const training of await this.announcedAhead(now)) this.armUnlessArmed(training, now)
    } catch (error) {
      log.error('Arming the checks of the trainings announced early', error)
    }
  }

  /** The announcement of `training`, by its database row: the chat history finds one by its date, and could take another training's. */
  async announcementSent(training: Training): Promise<number | undefined> {
    const announcementId = this.announcementOf(training) ?? await this.deps.store.findAnnouncement(this.deps.config.telegram.teamChat, training.scheduledAt)
    if (announcementId !== undefined) this.posts.set(training.scheduledAt.getTime(), announcementId)
    return announcementId
  }

  /** The trainings ahead the team already got the announcement of. */
  async announcedAhead(now: Date): Promise<Training[]> {
    const announced: Training[] = []
    for (const training of trainingsAhead(this.deps.calendar)(now, ANNOUNCEABLE_WEEKS)) {
      if (await this.announcementSent(training) !== undefined) announced.push(training)
    }
    return announced
  }

  /** Arms the checks of `training`, already announced; those armed or fired stay as they are. */
  armUnlessArmed(training: Training, now: Date): void {
    if (!this.timers.has(training.scheduledAt.getTime())) this.arm(training, now)
  }

  private forgetStarted(now: Date): void {
    // A day late: a training moved later is still ahead past its regular start
    const before = now.getTime() - DAY_MS
    for (const byTraining of [this.posts, this.timers, this.statuses]) {
      for (const scheduledAt of byTraining.keys()) if (scheduledAt < before) byTraining.delete(scheduledAt)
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

    const plan = planChecks(training, this.deps.settings().attendance, now)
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
      return [this.deps.timer(status.at, firedAt => {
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

  /** The announcement of `training` this process posted or found in the database, without reading anything. */
  announcementOf(training: Training): number | undefined {
    return this.posts.get(training.scheduledAt.getTime())
  }

  /** Whether `training` has an announcement to count: not cancelled, nor still waiting for its announcement. */
  isCountable(training: Training, now: Date): boolean {
    const announcementToCome = this.announcementOf(training) === undefined
      && this.deps.calendar.nextAnnouncement(now).training.scheduledAt.getTime() === training.scheduledAt.getTime()
    return !training.cancelled && !announcementToCome
  }

  /** The next training's count, for the /attendance admin command. */
  async countNext(now: Date): Promise<AttendanceCount | undefined> {
    return await this.readAttendance(this.deps.calendar.nextTraining(now), this.deps.liveHistory)
  }

  /** A training's count, the next one's unless told, for a reply or the panel; never throws. Pass `readable` false when it is read from MTProto and that is down: a read would hold the reply for its connect timeout. */
  async liveCount(readable: boolean, now: Date, training = this.deps.calendar.nextTraining(now)): Promise<LiveCount> {
    if (!readable) return 'unreadable'
    try {
      return await withTimeout(this.readAttendance(training, this.deps.liveHistory), LIVE_COUNT_TIMEOUT_MS, `Live attendance not read within ${LIVE_COUNT_TIMEOUT_MS / 1000}s`) ?? 'no announcement'
    } catch (error) {
      log.error('Reading the live attendance', error)
      return 'unreadable'
    }
  }

  private async findAnnouncement(training: Training, history: AttendanceDeps['liveHistory']): Promise<number | undefined> {
    return await this.announcementSent(training) ?? await history.findAnnouncement(this.deps.config.telegram.teamChat, training.scheduledAt)
  }

  /**
   * Reads the live 👍 count off the training post.
   * Undefined when the post cannot be found, so a missing post never cancels a training.
   */
  private async readAttendance(training: Training, history: AttendanceDeps['liveHistory']): Promise<AttendanceCount | undefined> {
    const announcementId = await this.findAnnouncement(training, history)
    if (announcementId === undefined) {
      log.warn('Attendance', 'Training post not found - skipping check')
      return undefined
    }

    const count = await history.getThumbsUpCount(this.deps.config.telegram.teamChat, announcementId)
    const threshold = training.minAttendance

    log.scheduler(`👍 Attendance: ${count}/${threshold} for training at ${formatDateTimeLocale(training.startsAt)}`)

    return { announcementId, count, threshold, training }
  }

  /** A due check: reads the count, then sends its post unless the count, the training or the history says not to. */
  private async runCheck(name: CheckName, training: Training, now: Date): Promise<void> {
    const label = POST_NAMES[name]
    try {
      const count = await this.readAttendance(training, this.deps.history)
      if (!count) return

      const reason = checkSkipReason(name, training, count, this.deps.settings().enableTrainerMessages)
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
