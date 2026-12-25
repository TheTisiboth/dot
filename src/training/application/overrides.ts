import { type Training, type TrainingCalendar, trainingCalendar } from '#training/domain/calendar'
import { type TrainingOverride } from '#training/domain/overrides'
import { type TrainingLocation } from '#config/env'
import * as templates from '#training/domain/templates'
import type { BotConfig, TeamSettings } from '#config/env'
import { log } from '#shared/logger'
import { formatDateTimeLocale, formatDayTime } from '#shared/formatters'
import { atTime } from '#shared/time'
import { type ExtraTrainingStore, type Messenger, type OverrideStore } from '#training/ports'
import { type AttendanceMonitor } from '#training/application/attendance'

// The /cancel menu: the next trainings an admin may cancel
const CANCELLABLE_COUNT = 4

/** Whether the team was told of a change on the announcement; `failed`: it went out, but the notice did not. */
type TeamTold = 'told' | 'notAnnounced' | 'failed'

/** The training as it was and as it now stands, and whether the team was told; or why nothing changed. */
export type OverrideResult = { before: Training; training: Training; teamTold: TeamTold } | { refused: string }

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
  const overrideOf = (scheduledAt: Date) => store.all().find(({ trainingAt }) => trainingAt.getTime() === scheduledAt.getTime())

  /** Re-arms the checks of `training`, and replies on its announcement if it went out. Never throws: the change is stored already. */
  const follow = async (training: Training, now: Date): Promise<TeamTold> => {
    try {
      const announcementId = await attendance.retrack(training, now)
      if (announcementId === undefined) return 'notAnnounced'
      await toTeam.text(templates.changeNotice(training), { replyTo: announcementId })
      return 'told'
    } catch (error) {
      log.error('Telling the team of a changed training', error)
      return 'failed'
    }
  }

  /** Stores `change` (none: the regular training back), re-arms its checks, and replies on its announcement if it went out. */
  const apply = async (scheduledAt: Date, change: TrainingOverride | undefined, now: Date): Promise<OverrideResult> => {
    const before = calendar.trainingStartingAt(scheduledAt)
    if (!before) return { refused: 'there is no training then' }
    if (before.startsAt <= now) return { refused: 'that training already started' }
    if (!change?.cancelled && (change?.startsAt ?? scheduledAt) <= now) return { refused: `the ${change?.startsAt ? 'new' : 'regular'} start is already past` }

    if (change) await store.save(change)
    else await store.remove(scheduledAt)
    // Built again so the change is applied: the calendar reads the overrides at each call
    const training = calendar.trainingStartingAt(scheduledAt)
    if (!training) return { refused: 'there is no training then' }
    log.scheduler(`✏️  Training of ${formatDateTimeLocale(scheduledAt)} ${change ? (change.cancelled ? 'cancelled' : 'moved') : 'restored'}`)

    return { before, training, teamTold: await follow(training, now) }
  }

  return {
    /** The next trainings, as /cancel offers them. */
    upcoming: (now: Date): Training[] => calendar.upcoming(now, CANCELLABLE_COUNT),

    /** The overrides of trainings still ahead, soonest first. */
    active: (now: Date): TrainingOverride[] => store.all()
      .filter(({ trainingAt, startsAt = trainingAt }) => startsAt > now)
      .sort((a, b) => a.trainingAt.getTime() - b.trainingAt.getTime()),

    /** `changedBy`: who cancels, by name, when known; `cancelReason`: why, for the team. An earlier change stays: the team hears what is off, when and where it was. */
    cancel: (scheduledAt: Date, { changedBy, cancelReason }: Pick<TrainingOverride, 'changedBy' | 'cancelReason'>, now: Date): Promise<OverrideResult> =>
      apply(scheduledAt, { ...overrideOf(scheduledAt), trainingAt: scheduledAt, cancelled: true, changedBy, cancelReason }, now),

    /** A new start (the same day), place and/or title; what is left out stays as it is, an earlier move included, but not who made it nor why it was cancelled. */
    move: (scheduledAt: Date, { startsAt, location, title }: { startsAt?: Date; location?: TrainingLocation; title?: string }, changedBy: string | undefined, now: Date): Promise<OverrideResult> =>
      apply(scheduledAt, { ...overrideOf(scheduledAt), trainingAt: scheduledAt, cancelled: false, ...(startsAt && { startsAt }), ...(location && { location }), ...(title && { title }), changedBy, cancelReason: undefined }, now),

    undo: (scheduledAt: Date, now: Date): Promise<OverrideResult> => apply(scheduledAt, undefined, now)
  }
}

/**
 * Why a save of the settings `next` must wait, if it must: a training ahead the team or an admin counts on would
 * vanish (its change and its 👍 are kept under its regular start), an announced one change place with no word to the
 * team, or the day of an extra one get a weekly one too.
 */
export const settingsConflict = ({ calendar, store, extras, attendance }: Pick<OverrideDeps, 'calendar' | 'store'> & { extras: Pick<ExtraTrainingStore, 'all'>; attendance: Pick<AttendanceMonitor, 'announcedAhead'> }) =>
  async (next: TeamSettings, now: Date): Promise<string | undefined> => {
    const nextWeekly = trainingCalendar(() => next, () => [], () => [])
    // From midnight: an extra training already over still takes its day
    const doubled = calendar.extrasFrom(atTime(now, { hour: 0, minute: 0 })).filter(({ scheduledAt }) => nextWeekly.trainingOn(scheduledAt))
    if (doubled.length > 0) return `these settings would put a weekly training on the day of an extra one (${doubled.map(({ startsAt }) => formatDayTime(startsAt)).join('; ')}). Save once that day is over`

    const nextCalendar = trainingCalendar(() => next, store.all, extras.all)
    const affected = store.all()
      .flatMap(({ trainingAt }) => calendar.trainingStartingAt(trainingAt) ?? [])
      .filter(({ scheduledAt, startsAt }) => startsAt > now && !nextCalendar.trainingStartingAt(scheduledAt))
    for (const training of await attendance.announcedAhead(now)) {
      const altered = nextCalendar.trainingStartingAt(training.scheduledAt)?.location.name !== training.location.name
      if (altered) affected.push(training)
    }
    if (affected.length === 0) return undefined
    const days = [...new Set(affected.map(({ startsAt }) => formatDayTime(startsAt)))].join('; ')
    return `these settings would drop or alter a training already announced or changed (${days}). Save once it is over, or undo its change first`
  }
