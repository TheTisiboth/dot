import { type Training, type TrainingCalendar } from '#training/domain/calendar'
import { type TrainingOverride } from '#training/domain/overrides'
import { type TrainingLocation } from '#config/env'
import * as templates from '#training/domain/templates'
import type { BotConfig } from '#config/env'
import { log } from '#shared/logger'
import { formatDateTimeLocale } from '#shared/formatters'
import { type Messenger, type OverrideStore } from '#training/ports'
import { type AttendanceMonitor } from './attendance'

// The /cancel menu: the next trainings an admin may cancel
const CANCELLABLE_COUNT = 4

/** The training as it was and as it now stands, and whether the team was told on its announcement; or why nothing changed. */
export type OverrideResult = { before: Training; training: Training; teamTold: boolean } | { refused: string }

interface OverrideDeps {
  config: Pick<BotConfig, 'telegram'>;
  calendar: TrainingCalendar;
  store: OverrideStore;
  attendance: Pick<AttendanceMonitor, 'retrack'>;
  messenger: Messenger;
}

export type TrainingOverrides = ReturnType<typeof trainingOverrides>

/** Cancel, move or restore one training; shared by the admin chat commands and the admin panel. */
export const trainingOverrides = ({ config, calendar, store, attendance, messenger }: OverrideDeps) => {
  const toTeam = messenger(config.telegram.teamChat)

  /** Stores `change` (none: the regular training back), re-arms its checks, and replies on its announcement if it went out. */
  const apply = async (scheduledAt: Date, change: TrainingOverride | undefined, now: Date): Promise<OverrideResult> => {
    const before = calendar.trainingStartingAt(scheduledAt)
    if (!before) return { refused: 'there is no training then' }
    if (scheduledAt <= now || before.startsAt <= now) return { refused: 'that training already started' }
    if (change?.startsAt && change.startsAt <= now) return { refused: 'the new start is already past' }

    if (change) await store.save(change)
    else await store.remove(scheduledAt)
    // Built again so the change is applied: the calendar reads the overrides at each call
    const training = calendar.trainingStartingAt(scheduledAt)
    if (!training) return { refused: 'there is no training then' }
    log.scheduler(`✏️  Training of ${formatDateTimeLocale(scheduledAt)} ${change ? (change.cancelled ? 'cancelled' : 'moved') : 'restored'}`)

    const announcementId = await attendance.retrack(training, now)
    if (announcementId === undefined) return { before, training, teamTold: false }
    await toTeam.text(templates.changeNotice(training), { replyTo: announcementId })
    return { before, training, teamTold: true }
  }

  return {
    /** The next trainings, as /cancel offers them. */
    upcoming: (now: Date): Training[] => calendar.upcoming(now, CANCELLABLE_COUNT),

    /** The overrides of trainings still ahead, soonest first. */
    active: (now: Date): TrainingOverride[] => store.all()
      .filter(({ trainingAt }) => trainingAt > now)
      .sort((a, b) => a.trainingAt.getTime() - b.trainingAt.getTime()),

    cancel: (scheduledAt: Date, now: Date): Promise<OverrideResult> => apply(scheduledAt, { trainingAt: scheduledAt, cancelled: true }, now),

    /** A new start (the same day) and/or place; what is left out stays regular. */
    move: (scheduledAt: Date, { startsAt, location }: { startsAt?: Date; location?: TrainingLocation }, now: Date): Promise<OverrideResult> =>
      apply(scheduledAt, { trainingAt: scheduledAt, cancelled: false, ...(startsAt && { startsAt }), ...(location && { location }) }, now),

    undo: (scheduledAt: Date, now: Date): Promise<OverrideResult> => apply(scheduledAt, undefined, now)
  }
}
