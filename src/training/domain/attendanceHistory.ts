import { type Training, type SeasonType } from '#training/domain/calendar'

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

/** A record, with whether one member gave 👍; null when the bot does not have their reactions to it. */
export interface MemberAttendanceRecord extends AttendanceRecord { joined: boolean | null }

/** How many trainings a member joined, of those not cancelled whose reactions are known, per weekday too. */
export interface MemberAttendance {
  trainings: number;
  joined: number;
  byWeekday: Array<{ weekday: number; trainings: number; joined: number }>;
}

export const memberAttendance = (records: readonly MemberAttendanceRecord[]): MemberAttendance => {
  const known = records.filter(({ outcome, joined }) => outcome !== 'cancelled' && joined !== null)
  const tally = (trainings: readonly MemberAttendanceRecord[]) => ({ trainings: trainings.length, joined: trainings.filter(({ joined }) => joined).length })
  const weekdays = [...new Set(known.map(({ trainingAt }) => trainingAt.getDay()))].sort((a, b) => a - b)
  return { ...tally(known), byWeekday: weekdays.map(weekday => ({ weekday, ...tally(known.filter(({ trainingAt }) => trainingAt.getDay() === weekday)) })) }
}
