import { type Training, type TrainingCalendar, type SeasonType } from './calendar'
import { DAY_MS } from '#shared/time'

type AttendanceOutcome = 'held' | 'lowAttendance' | 'cancelled'

/** One past training's attendance: counts only, kept without expiry for the charts (DOT-012). */
export interface AttendanceRecord {
  /** The regular start: what names the training. */
  trainingAt: Date;
  season: SeasonType;
  location: string;
  thumbsUp: number;
  needed: number;
  outcome: AttendanceOutcome;
}

// The final 👍, not the cancellation notice: players join after it went out, or leave after it did not
const outcomeOf = (thumbsUp: number, needed: number): AttendanceOutcome => thumbsUp < needed ? 'lowAttendance' : 'held'

export const attendanceRecord = (training: Training, thumbsUp: number): AttendanceRecord => ({
  trainingAt: training.scheduledAt,
  season: training.season,
  location: training.location.name,
  thumbsUp,
  needed: training.minAttendance,
  outcome: training.cancelled ? 'cancelled' : outcomeOf(thumbsUp, training.minAttendance)
})

/** A year of attendance at a glance: how the trainings went, the average 👍 of those not cancelled, per weekday too, the most attended first. */
export interface AttendanceSummary {
  held: number;
  lowAttendance: number;
  cancelled: number;
  average: number | null;
  byWeekday: Array<{ weekday: number; trainings: number; average: number }>;
}

const averageOf = (records: readonly AttendanceRecord[]) => records.reduce((sum, { thumbsUp }) => sum + thumbsUp, 0) / records.length

export const attendanceSummary = (records: readonly AttendanceRecord[]): AttendanceSummary => {
  const happened = records.filter(({ outcome }) => outcome !== 'cancelled')
  const weekdays = [...new Set(happened.map(({ trainingAt }) => trainingAt.getDay()))]
  return {
    held: records.filter(({ outcome }) => outcome === 'held').length,
    lowAttendance: records.filter(({ outcome }) => outcome === 'lowAttendance').length,
    cancelled: records.length - happened.length,
    average: happened.length > 0 ? averageOf(happened) : null,
    byWeekday: weekdays.map(weekday => {
      const onDay = happened.filter(({ trainingAt }) => trainingAt.getDay() === weekday)
      return { weekday, trainings: onDay.length, average: averageOf(onDay) }
    }).sort((a, b) => b.average - a.average)
  }
}

/** An announcement read back from the team chat: when it went out, and its 👍. */
export interface ArchivedAnnouncement { sentAt: Date; thumbsUp: number }

const MINUTE_MS = 60_000

/**
 * The attendance of the trainings announced in the chat's past, read with today's schedule. The
 * training is the practice the day after the post (scheduled posts go out 24h before); on a day
 * without one, the post time + 24h. Newest first, so a re-sent announcement wins over the one it replaced.
 */
export const archivedAttendance = (
  calendar: Pick<TrainingCalendar, 'trainingOn' | 'seasonConfigOn'>, announcements: ArchivedAnnouncement[], startedBy: Date
): AttendanceRecord[] => {
  const records = new Map<number, AttendanceRecord>()
  for (const { sentAt, thumbsUp } of announcements) {
    const dayAfter = new Date(Math.round((sentAt.getTime() + DAY_MS) / MINUTE_MS) * MINUTE_MS)
    const trainingAt = calendar.trainingOn(dayAfter)?.scheduledAt ?? dayAfter
    if (trainingAt > startedBy || records.has(trainingAt.getTime())) continue

    const { season, location, minAttendance } = calendar.seasonConfigOn(trainingAt)
    records.set(trainingAt.getTime(), {
      trainingAt, season, location: location.name, thumbsUp, needed: minAttendance, outcome: outcomeOf(thumbsUp, minAttendance)
    })
  }
  return [...records.values()]
}
