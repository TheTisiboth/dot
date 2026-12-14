import { type Settings, type TeamSettings, type TrainingLocation } from '#config/env'
import { EMOJIS } from '#shared/emojis'
import { type DateConfig, type TimeOfDay, atTime, getDateBefore, minutesBefore } from '#shared/time'
import { capitalize, formatClock, formatDateShort, formatTime, getDayName } from '#shared/formatters'
import { locationLink } from '#shared/html'
import { type TrainingOverride } from './overrides'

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
}

/** A practice at its configured time, before any override. */
interface Practice {
  at: Date;
  seasonConfig: SeasonConfig;
}

const SEARCH_DAYS = 14

const addDays = (date: Date, days: number): Date => {
  const result = new Date(date)
  result.setDate(date.getDate() + days)
  return result
}

export type TrainingCalendar = ReturnType<typeof trainingCalendar>

/** The seasons and their practices: which training is next, when it is announced, the schedule. Reads the seasons and overrides at each call. */
export const trainingCalendar = (settings: Settings, overrides: () => readonly TrainingOverride[]) => {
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

  const toTraining = ({ at, seasonConfig }: Practice): Training => {
    const override = overrides().find(({ trainingAt }) => trainingAt.getTime() === at.getTime())
    const startsAt = override?.startsAt ?? at
    const { throwingMinutesBefore } = seasonConfig

    return {
      scheduledAt: at,
      startsAt,
      throwingAt: throwingMinutesBefore === 0 ? undefined : minutesBefore(startsAt, throwingMinutesBefore),
      location: override?.location ?? seasonConfig.location,
      season: seasonConfig.season,
      minAttendance: seasonConfig.minAttendance,
      keyRequestEnabled: seasonConfig.keyRequestEnabled,
      cancelled: override?.cancelled ?? false
    }
  }

  /** Walks day by day so each candidate uses its own season's practices (season switches change the weekdays). */
  const nextPractice = (after: Date): Practice => {
    for (let offset = 0; offset < SEARCH_DAYS; offset++) {
      const day = addDays(after, offset)
      const seasonConfig = seasonConfigOn(day)
      const practice = seasonConfig.practices.find(({ day: weekday }) => weekday === day.getDay())
      const at = practice && atTime(day, practice.time)
      if (at && at > after) return { at, seasonConfig }
    }
    throw new Error(`No practice within ${SEARCH_DAYS} days after ${after.toISOString()}`)
  }

  const trainingOn = (day: Date): Training | undefined => {
    const seasonConfig = seasonConfigOn(day)
    const practice = seasonConfig.practices.find(({ day: weekday }) => weekday === day.getDay())
    return practice && toTraining({ at: atTime(day, practice.time), seasonConfig })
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
    trainingStartingAt: (at: Date): Training | undefined => {
      const seasonConfig = seasonConfigOn(at)
      const isPractice = seasonConfig.practices.some(({ day, time }) => day === at.getDay() && formatTime(time) === formatClock(at))
      return isPractice ? toTraining({ at, seasonConfig }) : undefined
    },

    /** The training that was at `at`, even when the weekly schedule changed since: the rest is read from the season of that date. */
    pastTrainingAt: (at: Date): Training => toTraining({ at, seasonConfig: seasonConfigOn(at) }),

    /** Practice times of every season, so a season switch never lands on a time with no check registered. */
    practiceTimes: (): TimeOfDay[] => {
      const { winter, summer } = settings().seasons
      const practices = [...winter.practices, ...summer.practices]
      return [...new Map(practices.map(({ time }) => [formatTime(time), time])).values()]
    },

    /** The next training to start after `after`, overrides applied. */
    nextTraining: (after: Date): Training => upcoming(after, 1)[0],

    /** The training on `day`'s calendar date, if its season has a practice that weekday. */
    trainingOn,

    /** The next `count` trainings to start after `after`, overrides applied. */
    upcoming,

    /** The next training whose announcement is still ahead. The cron fires at the practice's configured time, which an override does not move. */
    nextAnnouncement: (now: Date): { announcesAt: Date; training: Training } => {
      const practice = nextPractice(addDays(now, 1))
      return { announcesAt: addDays(practice.at, -1), training: toTraining(practice) }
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
