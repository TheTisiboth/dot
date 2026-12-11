import { type BotConfig, type Settings, type TeamSettings, type TrainingLocation } from '#config/env'
import { EMOJIS } from '#shared/emojis'
import { type DateConfig, type TimeOfDay, atTime, getDateBefore, minutesBefore } from '#shared/time'
import { capitalize, formatClock, formatDateShort, formatTime, getDayName } from '#shared/formatters'
import { locationLink } from '#shared/html'

export type SeasonType = 'winter' | 'summer'

type SeasonSettings = TeamSettings['seasons'][SeasonType]
type SeasonConfig = SeasonSettings & { season: SeasonType }
type PracticeDay = SeasonSettings['practices'][number]

/** One practice as the team sees it: exceptional overrides applied, season rules resolved. */
export interface Training {
  startsAt: Date;
  throwingAt?: Date;
  location: TrainingLocation;
  season: SeasonType;
  minAttendance: number;
  keyRequestEnabled: boolean;
  cancelled: boolean;
}

/** A practice at its configured time, before any exceptional override. */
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

/** The seasons and their practices: which training is next, when it is announced, the schedule. Reads the seasons from `settings` at each call. */
export const trainingCalendar = (settings: Settings, { exceptionalTraining }: Pick<BotConfig, 'exceptionalTraining'>) => {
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
    const { time, location, cancelled } = exceptionalTraining
    const startsAt = time ? atTime(at, time) : at
    const { throwingMinutesBefore } = seasonConfig

    return {
      startsAt,
      throwingAt: throwingMinutesBefore === 0 ? undefined : minutesBefore(startsAt, throwingMinutesBefore),
      location: location ?? seasonConfig.location,
      season: seasonConfig.season,
      minAttendance: seasonConfig.minAttendance,
      keyRequestEnabled: seasonConfig.keyRequestEnabled,
      cancelled: cancelled ?? false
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

  return {
    seasonOn,
    seasonConfigOn,

    /** The training whose configured start is `at`, if any: what the cron tick 24h before announces. */
    trainingStartingAt: (at: Date): Training | undefined => {
      const seasonConfig = seasonConfigOn(at)
      const isPractice = seasonConfig.practices.some(({ day, time }) => day === at.getDay() && formatTime(time) === formatClock(at))
      return isPractice ? toTraining({ at, seasonConfig }) : undefined
    },

    /** Practice times of every season, so a season switch never lands on a time with no check registered. */
    practiceTimes: (): TimeOfDay[] => {
      const { winter, summer } = settings().seasons
      const practices = [...winter.practices, ...summer.practices]
      return [...new Map(practices.map(({ time }) => [formatTime(time), time])).values()]
    },

    /** The next training after `after`: which one is picked by its configured time, which EXCEPTIONAL_TIME does not move. */
    nextTraining: (after: Date): Training => toTraining(nextPractice(after)),

    /** The next training whose announcement is still ahead. The cron fires at the practice's configured time, which EXCEPTIONAL_TIME does not move. */
    nextAnnouncement: (now: Date): { announcesAt: Date; training: Training } => {
      let practice = nextPractice(now)
      if (addDays(practice.at, -1) <= now) practice = nextPractice(addDays(practice.at, 1))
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
