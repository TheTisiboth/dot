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

/** What `/status` and the panel's overview show of the next training: one reading, two renderings. */
export const trainingStatus = (calendar: TrainingCalendar, attendance: Pick<AttendanceMonitor, 'liveCount' | 'checksOf' | 'announcementOf'>) =>
  async (historyReadable: boolean, now: Date): Promise<TrainingStatus> => {
    const training = calendar.nextTraining(now)
    const count = await attendance.liveCount(historyReadable, now)
    const regularPlace = calendar.seasonConfigOn(training.scheduledAt).location.name
    const moved = training.startsAt.getTime() !== training.scheduledAt.getTime() || training.location.name !== regularPlace
    return {
      training,
      state: training.cancelled ? 'cancelled' : moved ? 'moved' : 'regular',
      nextAnnouncement: calendar.nextAnnouncement(now),
      announcementId: typeof count === 'object' ? count.announcementId : attendance.announcementOf(training),
      count,
      checks: attendance.checksOf(training)
    }
  }

export type TrainingStatusReader = ReturnType<typeof trainingStatus>
