import { type TrainingCalendar, type Training } from '#training/domain/calendar'
import { type CheckStatuses } from '#training/domain/attendance'
import { type AttendanceMonitor, type LiveCount } from './attendance'

type TrainingState = 'regular' | 'moved' | 'cancelled'

/** The next training as the bot sees it at `now`: its announcement, the live count, the checks. */
export interface TrainingStatus {
  training: Training;
  state: TrainingState;
  nextAnnouncement: ReturnType<TrainingCalendar['nextAnnouncement']>;
  announcementId?: number;
  count: LiveCount;
  checks: CheckStatuses;
}

// No season has more than a practice a day
const PRACTICES_PER_WEEK_MAX = 7

/** Whether an admin changed `training`: cancelled, or moved in time or place. */
export const trainingState = (calendar: TrainingCalendar) => (training: Training): TrainingState => {
  const moved = training.startsAt.getTime() !== training.scheduledAt.getTime() || training.location.name !== calendar.seasonConfigOn(training.scheduledAt).location.name
  return training.cancelled ? 'cancelled' : moved ? 'moved' : 'regular'
}

/** The trainings of the next `weeks`, by regular start. */
export const trainingsAhead = (calendar: TrainingCalendar) => (now: Date, weeks: number): Training[] => {
  const until = new Date(now)
  until.setDate(until.getDate() + 7 * weeks)
  return calendar.upcoming(now, PRACTICES_PER_WEEK_MAX * weeks).filter(({ scheduledAt }) => scheduledAt < until)
}

/** What `/status` and the panel's overview show of the next training: one reading, two renderings. */
export const trainingStatus = (calendar: TrainingCalendar, attendance: Pick<AttendanceMonitor, 'liveCount' | 'checksOf' | 'announcementOf'>) =>
  async (historyReadable: boolean, now: Date): Promise<TrainingStatus> => {
    const training = calendar.nextTraining(now)
    const count = await attendance.liveCount(historyReadable, now)
    return {
      training,
      state: trainingState(calendar)(training),
      nextAnnouncement: calendar.nextAnnouncement(now),
      announcementId: typeof count === 'object' ? count.announcementId : attendance.announcementOf(training),
      count,
      checks: attendance.checksOf(training)
    }
  }

export type TrainingStatusReader = ReturnType<typeof trainingStatus>
