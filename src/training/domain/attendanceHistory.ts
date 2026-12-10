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

/** What the chats or the stored posts tell of a training once it started. */
export interface AttendanceFacts { thumbsUp: number; cancellationSent: boolean }

export const attendanceRecord = (training: Training, { thumbsUp, cancellationSent }: AttendanceFacts): AttendanceRecord => ({
  trainingAt: training.scheduledAt,
  season: training.season,
  location: training.location.name,
  thumbsUp,
  needed: training.minAttendance,
  outcome: training.cancelled ? 'cancelled' : cancellationSent ? 'lowAttendance' : 'held'
})

/** A year of attendance at a glance: how the trainings went, the average 👍 of those not cancelled, per weekday too. */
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
  const weekdays = [...new Set(happened.map(({ trainingAt }) => trainingAt.getDay()))].sort((a, b) => a - b)
  return {
    held: records.filter(({ outcome }) => outcome === 'held').length,
    lowAttendance: records.filter(({ outcome }) => outcome === 'lowAttendance').length,
    cancelled: records.length - happened.length,
    average: happened.length > 0 ? averageOf(happened) : null,
    byWeekday: weekdays.map(weekday => {
      const onDay = happened.filter(({ trainingAt }) => trainingAt.getDay() === weekday)
      return { weekday, trainings: onDay.length, average: averageOf(onDay) }
    })
  }
}

/** An announcement read back from the team chat: when it went out, and its 👍. */
export interface ArchivedAnnouncement { sentAt: Date; thumbsUp: number }

const MINUTE_MS = 60_000

/**
 * The attendance of the trainings announced in the chat's past, read with today's schedule. The
 * training is the practice the day after the post (scheduled posts go out 24h before); on a day
 * without one, the post time + 24h. Low attendance: a cancellation notice in the 24h before it.
 * Newest first, so a re-sent announcement wins over the one it replaced.
 */
export const archivedAttendance = (
  calendar: Pick<TrainingCalendar, 'trainingOn' | 'seasonConfigOn'>, announcements: ArchivedAnnouncement[], cancellationNotices: Date[], now: Date
): AttendanceRecord[] => {
  const records = new Map<number, AttendanceRecord>()
  for (const { sentAt, thumbsUp } of announcements) {
    const dayAfter = new Date(Math.round((sentAt.getTime() + DAY_MS) / MINUTE_MS) * MINUTE_MS)
    const trainingAt = calendar.trainingOn(dayAfter)?.scheduledAt ?? dayAfter
    if (trainingAt > now || records.has(trainingAt.getTime())) continue

    const cancellationSent = cancellationNotices.some(notice => notice <= trainingAt && trainingAt.getTime() - notice.getTime() < DAY_MS)
    const { season, location, minAttendance } = calendar.seasonConfigOn(trainingAt)
    records.set(trainingAt.getTime(), {
      trainingAt, season, location: location.name, thumbsUp, needed: minAttendance, outcome: cancellationSent ? 'lowAttendance' : 'held'
    })
  }
  return [...records.values()]
}
