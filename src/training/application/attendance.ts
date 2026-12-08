import { type SeasonManager, type Training } from '#training/domain/season'
import { type TrainingMessages } from './messages'
import * as templates from '#training/domain/templates'
import { type Attendance } from '#training/domain/templates'
import { CANCELLATION_SIGNATURE } from '#training/domain/markers'
import type { BotConfig } from '#config/env'
import { withTimeout } from '#shared/async'
import { log } from '#shared/logger'
import { hoursBefore } from '#shared/time'
import { formatDateTimeLocale } from '#shared/formatters'
import { type CheckName, type CheckStatuses, planChecks } from '#training/domain/attendance'
import { skipReason } from '#training/domain/skips'
import { type ChatPoster, type Messenger, type Timer, type TrainingHistory } from '#training/ports'

export const CHECK_LABELS: Record<CheckName, string> = { reminder: 'Attendance reminder', cancellation: 'Cancellation notice' }

// A command reply waits for it: past this, the reply goes out without the count
export const LIVE_COUNT_TIMEOUT_MS = 5_000

interface AttendanceCheck extends Attendance {
  announcementId: number
  training: Training
}

/** What the team chat history says of the next training: its 👍 count, or why there is none. */
export type LiveCount = AttendanceCheck | 'no announcement' | 'unreadable'

/** The attendance reminder and the cancellation notice, read off the announcement's 👍 count. */
export class AttendanceMonitor {
  private readonly config: Pick<BotConfig, 'telegram' | 'attendance'>
  private readonly seasonManager: SeasonManager
  private readonly messages: TrainingMessages
  private readonly history: TrainingHistory
  private readonly toTeam: ChatPoster
  private readonly toTrainers: ChatPoster
  private readonly timer: Timer

  // Keyed by training start: consecutive days can have two trainings announced at once
  private readonly posts = new Map<number, number>()
  private readonly timers = new Map<number, Array<() => void>>()
  private readonly statuses = new Map<number, CheckStatuses>()

  constructor(config: Pick<BotConfig, 'telegram' | 'attendance'>, seasonManager: SeasonManager, messages: TrainingMessages, history: TrainingHistory, messenger: Messenger, timer: Timer) {
    this.config = config
    this.seasonManager = seasonManager
    this.messages = messages
    this.history = history
    this.toTeam = messenger(config.telegram.teamChat)
    this.toTrainers = messenger(config.telegram.trainerChat)
    this.timer = timer
  }

  /** The announcement just posted: its 👍 reactions are the attendance count. */
  track(training: Training, messageId: number, now: Date): void {
    for (const byTraining of [this.posts, this.timers, this.statuses]) for (const startsAt of byTraining.keys()) if (startsAt < now.getTime()) byTraining.delete(startsAt)

    this.posts.set(training.startsAt.getTime(), messageId)
    this.arm(training, now)
  }

  /** On startup: the next training's checks, which the restart dropped. */
  armTimers(now: Date): void {
    this.arm(this.seasonManager.nextTraining(now), now)
  }

  /**
   * Arms one-shot timers for the attendance checks of `training`, replacing any it had.
   * A boundary that already passed fires immediately (catch-up); the history check keeps that from double-posting.
   */
  private arm(training: Training, now: Date): void {
    const key = training.startsAt.getTime()
    this.timers.get(key)?.forEach(cancel => { cancel() })
    this.timers.delete(key)

    const plan = planChecks(training, this.config.attendance, now)
    if (training.cancelled) {
      log.scheduler('⏭️  Attendance checks skipped - training cancelled')
      this.statuses.set(key, plan)
      return
    }

    const statuses: CheckStatuses = {}
    this.statuses.set(key, statuses)
    const checks: Record<CheckName, () => Promise<void>> = {
      reminder: () => this.runReminderCheck(training),
      cancellation: () => this.runCancellationCheck(training)
    }
    this.timers.set(key, (['reminder', 'cancellation'] as const).flatMap(name => {
      const status = plan[name]
      const label = CHECK_LABELS[name]
      statuses[name] = status
      if (status.state === 'skipped') {
        log.scheduler(`⏭️  ${label} skipped - ${status.reason}`)
        return []
      }

      log.scheduler(`⏰ ${label} armed for ${status.at <= now ? 'now (catch-up)' : formatDateTimeLocale(status.at)}`)
      return [this.timer(status.at, firedAt => {
        statuses[name] = { state: 'fired', at: firedAt }
        void checks[name]()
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
    return { ...this.statuses.get(training.startsAt.getTime()) }
  }

  /** The announcement of `training` this process posted or found, without reading the history. */
  announcementOf(training: Training): number | undefined {
    return this.posts.get(training.startsAt.getTime())
  }

  /** Whether `training` has an announcement to count: not cancelled, nor still waiting for its announcement. */
  isCountable(training: Training, now: Date): boolean {
    const announcementToCome = this.announcementOf(training) === undefined
      && this.seasonManager.nextAnnouncement(now).training.startsAt.getTime() === training.startsAt.getTime()
    return !training.cancelled && !announcementToCome
  }

  /** Exposed for the /attendance admin command. */
  async inspect(now: Date): Promise<AttendanceCheck | null> {
    return await this.getAttendance(this.seasonManager.nextTraining(now))
  }

  /** The next training's count for a command reply; never throws. Pass `readable` false when MTProto is down: a read would hold the reply for its connect timeout. */
  async liveCount(readable: boolean, now: Date): Promise<LiveCount> {
    if (!readable) return 'unreadable'
    try {
      return await withTimeout(this.inspect(now), LIVE_COUNT_TIMEOUT_MS, `Live attendance not read within ${LIVE_COUNT_TIMEOUT_MS / 1000}s`) ?? 'no announcement'
    } catch (error) {
      log.error('Reading the live attendance', error)
      return 'unreadable'
    }
  }

  /**
   * Reads the live 👍 count off the training post.
   * Returns null when the post cannot be found, so a missing post never cancels a training.
   */
  private async getAttendance(training: Training): Promise<AttendanceCheck | null> {
    const trainingAt = training.startsAt
    const { teamChat } = this.config.telegram

    const announcementId = this.posts.get(trainingAt.getTime()) ?? await this.history.findAnnouncement(teamChat.chatId, teamChat.threadId, trainingAt)
    if (announcementId === undefined) {
      log.warn('Attendance', 'Training post not found - skipping check')
      return null
    }
    this.posts.set(trainingAt.getTime(), announcementId)

    const count = await this.history.getThumbsUpCount(teamChat.chatId, announcementId)
    const threshold = training.minAttendance

    log.scheduler(`👍 Attendance: ${count}/${threshold} for training at ${formatDateTimeLocale(trainingAt)}`)

    return { announcementId, count, threshold, training }
  }

  private async runReminderCheck(training: Training): Promise<void> {
    try {
      const attendance = await this.getAttendance(training)
      if (!attendance) return

      const { announcementId, count, threshold } = attendance
      const { teamChat } = this.config.telegram

      if (count >= threshold) {
        log.scheduler(`⏭️  Attendance reminder skipped - attendance reached (${count}/${threshold})`)
        return
      }

      if (await this.history.hasBotReplyTo(teamChat.chatId, teamChat.threadId, announcementId)) {
        log.scheduler('⏭️  Attendance reminder already sent - skipping')
        return
      }

      const message = await this.messages.attendanceReminder(training, { count, threshold })
      await this.toTeam.text(message, {
        replyTo: announcementId,
        fallback: () => templates.attendanceReminder(training, { count, threshold })
      })

      log.scheduler(`📣 Attendance reminder sent to team (${count}/${threshold})`)
    } catch (error) {
      log.error('Sending attendance reminder', error)
    }
  }

  private async runCancellationCheck(training: Training): Promise<void> {
    try {
      const attendance = await this.getAttendance(training)
      if (!attendance) return

      const { count, threshold } = attendance

      if (count >= threshold) {
        log.scheduler(`⏭️  Cancellation notice skipped - attendance reached (${count}/${threshold})`)
        return
      }

      const reason = skipReason('cancellationNotice', training, this.config.telegram.enableTrainerMessages)
      if (reason) {
        log.scheduler(`⏭️  Cancellation notice skipped - ${reason}`)
        return
      }

      const { trainerChat } = this.config.telegram
      const since = hoursBefore(training.startsAt, this.config.attendance.cancelHoursBefore + 1)
      if (await this.history.hasBotMessageContaining(trainerChat.chatId, trainerChat.threadId, CANCELLATION_SIGNATURE, since)) {
        log.scheduler('⏭️  Cancellation notice already sent - skipping')
        return
      }

      await this.toTrainers.text(templates.cancellationNotice(training, { count, threshold }, this.config.attendance.cancelHoursBefore))

      log.scheduler(`❌ Cancellation notice sent to trainers (${count}/${threshold})`)
    } catch (error) {
      log.error('Sending cancellation notice', error)
    }
  }
}
