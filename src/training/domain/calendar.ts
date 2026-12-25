import { type Settings, type TeamSettings, type TrainingLocation } from '#config/env'
import { EMOJIS } from '#shared/emojis'
import { type DateConfig, type TimeOfDay, atTime, getDateBefore, hoursBefore, minutesBefore } from '#shared/time'
import { capitalize, formatDateShort, formatIsoDay, formatTime, getDayName } from '#shared/formatters'
import { locationLink } from '#shared/html'
import { type TrainingOverride } from '#training/domain/overrides'
import { type ExtraTraining } from '#training/domain/extraTraining'

export type SeasonType = 'winter' | 'summer'

type SeasonSettings = TeamSettings['seasons'][SeasonType]
type SeasonConfig = SeasonSettings & { season: SeasonType }
type PracticeDay = SeasonSettings['practices'][number]

/** One practice as the team sees it: its override applied, season rules resolved. */
export interface Training {
  /** The regular start, before any override: what names the training (its override, its stored posts, its checks). */
  scheduledAt: Date;
  startsAt: Date;
  throwingAt?: Date;
  location: TrainingLocation;
  season: SeasonType;
  minAttendance: number;
  keyRequestEnabled: boolean;
  cancelled: boolean;
  /** Set when a trainer added it: as it was added, before any override. */
  extra?: ExtraTraining;
  /** Who cancelled or moved it, by name. */
  changedBy?: string;
  /** Why it is cancelled, when told. */
  cancelReason?: string;
  /** What it is instead of a training, like a test match: same slot and posts, named so. */
  title?: string;
}

/** A practice at its configured time, or an extra training as it was added, before any override. */
interface Practice {
  at: Date;
  seasonConfig: SeasonConfig;
  extra?: ExtraTraining;
}

const SEARCH_DAYS = 14

const addDays = (date: Date, days: number): Date => {
  const result = new Date(date)
  result.setDate(date.getDate() + days)
  return result
}

export type TrainingCalendar = ReturnType<typeof trainingCalendar>

/** The seasons and their practices: which training is next, when it is announced, the schedule. Reads the seasons, overrides and extra trainings at each call. */
export const trainingCalendar = (settings: Settings, overrides: () => readonly TrainingOverride[], extras: () => readonly ExtraTraining[]) => {
  const seasonOn = (date: Date): SeasonType => {
    const { seasons } = settings()
    const startThisYear = ({ month, day }: DateConfig): Date => new Date(date.getFullYear(), month - 1, day)
    const winterStartDate = startThisYear(seasons.winter.startDate)
    const summerStartDate = startThisYear(seasons.summer.startDate)

    const winterStarted = date >= winterStartDate
    const summerStarted = date >= summerStartDate
    // Both or neither started this year: the later start in the year is the current one (it wraps over new year)
    if (winterStarted === summerStarted) return winterStartDate > summerStartDate ? 'winter' : 'summer'
    return winterStarted ? 'winter' : 'summer'
  }

  const seasonConfigOn = (date: Date): SeasonConfig => {
    const season = seasonOn(date)
    return { season, ...settings().seasons[season] }
  }

  const toTraining = ({ at, seasonConfig, extra }: Practice): Training => {
    const override = overrides().find(({ trainingAt }) => trainingAt.getTime() === at.getTime())
    const startsAt = override?.startsAt ?? at
    const { throwingMinutesBefore } = seasonConfig

    return {
      scheduledAt: at,
      startsAt,
      throwingAt: throwingMinutesBefore === 0 ? undefined : minutesBefore(startsAt, throwingMinutesBefore),
      location: override?.location ?? extra?.location ?? seasonConfig.location,
      season: seasonConfig.season,
      minAttendance: seasonConfig.minAttendance,
      keyRequestEnabled: seasonConfig.keyRequestEnabled,
      cancelled: override?.cancelled ?? false,
      ...(extra && { extra }),
      ...(override?.changedBy !== undefined && { changedBy: override.changedBy }),
      ...(override?.cancelReason !== undefined && { cancelReason: override.cancelReason }),
      ...(override?.title !== undefined && { title: override.title })
    }
  }

  const inBreak = (day: Date): boolean => {
    const { trainingBreak } = settings()
    const isoDay = formatIsoDay(day)
    return trainingBreak !== undefined && trainingBreak.from <= isoDay && isoDay <= trainingBreak.to
  }

  /** The one practice planned on `day`, whatever the break: the extra training added that day, else its season's weekly one. */
  const plannedOn = (day: Date): Practice | undefined => {
    const seasonConfig = seasonConfigOn(day)
    const extra = extras().find(({ trainingAt }) => trainingAt.toDateString() === day.toDateString())
    if (extra) return { at: extra.trainingAt, seasonConfig, extra }
    const practice = seasonConfig.practices.find(({ day: weekday }) => weekday === day.getDay())
    return practice && { at: atTime(day, practice.time), seasonConfig }
  }

  /** The practice that takes place on `day`: a break takes the weekly ones away, not an extra one. */
  const practiceOn = (day: Date): Practice | undefined => {
    const planned = plannedOn(day)
    return planned?.extra || !inBreak(day) ? planned : undefined
  }

  /** Walks day by day so each candidate uses its own season's practices (season switches change the weekdays). */
  const nextPractice = (after: Date): Practice => {
    // The days of a break do not count: however long it is, a practice follows it
    for (let day = after, left = SEARCH_DAYS; left > 0; day = addDays(day, 1)) {
      const practice = practiceOn(day)
      if (practice && practice.at > after) return practice
      if (!inBreak(day)) left--
    }
    throw new Error(`No practice within ${SEARCH_DAYS} days outside a break after ${after.toISOString()}`)
  }

  const trainingOn = (day: Date): Training | undefined => {
    const practice = practiceOn(day)
    return practice && toTraining(practice)
  }

  const trainingStartingAt = (at: Date): Training | undefined => {
    const practice = practiceOn(at)
    return practice?.at.getTime() === at.getTime() ? toTraining(practice) : undefined
  }

  const upcoming = (after: Date, count: number): Training[] => {
    // An override moves a training within its day: today's can be ahead past its regular start, or over before it
    const today = trainingOn(after)
    const trainings = today && today.startsAt > after ? [today] : []
    for (let at = today && today.scheduledAt > after ? today.scheduledAt : after; trainings.length < count;) {
      const practice = nextPractice(at)
      trainings.push(toTraining(practice))
      at = practice.at
    }
    return trainings
  }

  return {
    seasonOn,
    seasonConfigOn,

    /** The training whose configured start is `at`, if any: what the cron tick 24h before announces. */
    trainingStartingAt,

    /** The training that was at `at`, even when the weekly schedule changed since: the rest is read from the season of that date. */
    pastTrainingAt: (at: Date): Training => trainingStartingAt(at) ?? toTraining({ at, seasonConfig: seasonConfigOn(at) }),

    /** Practice times of every season, so a season switch never lands on a time with no check registered, and those of the extra trainings. */
    practiceTimes: (): TimeOfDay[] => {
      const { winter, summer } = settings().seasons
      const times = [...winter.practices, ...summer.practices].map(({ time }) => time)
      const extraTimes = extras().map(({ trainingAt }) => ({ hour: trainingAt.getHours(), minute: trainingAt.getMinutes() }))
      return [...new Map([...times, ...extraTimes].map(time => [formatTime(time), time])).values()]
    },

    /** Whether a practice is planned at `at`, even if a break takes it away. */
    isPlannedAt: (at: Date): boolean => plannedOn(at)?.at.getTime() === at.getTime(),

    /** The extra trainings from `from` on, however far, soonest first. */
    extrasFrom: (from: Date): Training[] => extras()
      .flatMap(({ trainingAt }) => trainingAt >= from ? trainingStartingAt(trainingAt) ?? [] : [])
      .sort((a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime()),

    /** The next training to start after `after`, overrides applied. */
    nextTraining: (after: Date): Training => upcoming(after, 1)[0],

    /** The training on `day`'s calendar date, if its season has a practice that weekday or one was added. */
    trainingOn,

    /** The next `count` trainings to start after `after`, overrides applied. */
    upcoming,

    /** The next training whose announcement is still ahead. The cron fires at the practice's configured time, which an override does not move. */
    nextAnnouncement: (now: Date): { announcesAt: Date; training: Training } => {
      const practice = nextPractice(addDays(now, 1))
      return { announcesAt: addDays(practice.at, -1), training: toTraining(practice) }
    },

    /**
     * The trainings whose announcement tick already passed, while their first attendance check is still ahead: what a restart
     * over the tick may still send. Past that check, a late announcement would get it right away, before anyone could answer.
     */
    pastAnnouncements: (now: Date): Array<{ announcesAt: Date; training: Training }> => {
      const { reminderHoursBefore } = settings().attendance
      return upcoming(now, 2)
        .map(training => ({ announcesAt: addDays(training.scheduledAt, -1), training }))
        .filter(({ announcesAt, training }) => announcesAt <= now && hoursBefore(training.startsAt, reminderHoursBefore) > now)
    },

    trainingDaysText: (season: SeasonType): string => settings().seasons[season].practices
      .map(practice => `${getDayName(practice.day)} at ${formatTime(practice.time)}`)
      .join(', '),

    /** The /info schedule: every season with its dates, practices and location. */
    scheduleText: (now: Date): string => {
      const { winter, summer } = settings().seasons
      return `${EMOJIS.CALENDAR} Training schedule

${seasonText('winter', winter, summer.startDate, now)}

${seasonText('summer', summer, winter.startDate, now)}`
    }
  }
}

const formatPracticeDays = (practices: PracticeDay[]): string => practices
  .map(p => `   • ${getDayName(p.day)}s at ${formatTime(p.time)}`)
  .join('\n')

const seasonText = (season: SeasonType, seasonConfig: SeasonSettings, nextSeasonStart: DateConfig, now: Date): string => {
  const emoji = season === 'winter' ? EMOJIS.WINTER : EMOJIS.SUMMER
  const start = formatDateShort(seasonConfig.startDate)
  const end = formatDateShort(getDateBefore(nextSeasonStart, now))

  return `${emoji} ${capitalize(season)} (${start} - ${end}):
${formatPracticeDays(seasonConfig.practices)}
   ${EMOJIS.LOCATION} ${locationLink(seasonConfig.location)}`
}
