import { type TrainingCalendar, type Training } from '#training/domain/calendar'
import { type CheckStatuses } from '#training/domain/attendance'
import { TRAINING_MS, trainingEvent } from '#training/domain/templates'
import { type AttendanceStore } from '#training/ports'
import type { Settings } from '#config/env'
import { formatIsoDay } from '#shared/formatters'
import { atTime } from '#shared/time'
import { type AttendanceMonitor, type LiveCount } from '#training/application/attendance'

type TrainingState = 'regular' | 'extra' | 'moved' | 'cancelled'

/** Where a training's announcement stands; `off`: none comes by itself; `unreadable` when the history that would tell cannot be read. */
export type AnnouncementStatus = { state: 'posted'; id: number } | { state: 'due'; at: Date } | { state: 'missing' } | { state: 'unreadable' } | { state: 'off' }

/** The next training as the bot sees it at `now`: its announcement, the live count, the checks. */
export interface TrainingStatus {
  training: Training;
  state: TrainingState;
  announcement: AnnouncementStatus;
  count: LiveCount;
  checks: CheckStatuses;
}

// No season has more than a practice a day
const PRACTICES_PER_WEEK_MAX = 7

/** Whether an admin changed `training`: cancelled, or moved in time or place, or given a title; else whether it is a weekly or an extra one. */
export const trainingState = (calendar: TrainingCalendar) => (training: Training): TrainingState => {
  const { name, url } = (training.extra ?? calendar.seasonConfigOn(training.scheduledAt)).location
  const moved = training.startsAt.getTime() !== training.scheduledAt.getTime() || training.location.name !== name || training.location.url !== url || training.title !== undefined
  return training.cancelled ? 'cancelled' : moved ? 'moved' : training.extra ? 'extra' : 'regular'
}

/** The trainings of the next `weeks`, by regular start, then the extra ones later than that: whoever added one must find it. */
export const trainingsAhead = (calendar: TrainingCalendar) => (now: Date, weeks: number): Training[] => {
  const until = new Date(now)
  until.setDate(until.getDate() + 7 * weeks)
  return [...calendar.upcoming(now, PRACTICES_PER_WEEK_MAX * weeks).filter(({ scheduledAt }) => scheduledAt < until), ...calendar.extrasFrom(until)]
}

/** The trainings of `month` (YYYY-MM). The days before today as recorded, without title nor why one was cancelled: the weekly schedule may have changed since. */
export const trainingsOfMonth = (calendar: TrainingCalendar, store: Pick<AttendanceStore, 'all'>) => async (month: string, now: Date): Promise<Array<Pick<Training, 'startsAt' | 'location' | 'cancelled' | 'cancelReason' | 'title'>>> => {
  const today = atTime(now, { hour: 0, minute: 0 })
  const recorded = (await store.all())
    .filter(({ trainingAt }) => trainingAt < today && formatIsoDay(trainingAt).startsWith(month))
    .map(({ trainingAt, location, outcome }) => ({ startsAt: trainingAt, location: { name: location }, cancelled: outcome === 'cancelled' }))

  const [year, monthNumber] = month.split('-').map(Number)
  const days = Array.from({ length: new Date(year, monthNumber, 0).getDate() }, (_, index) => new Date(year, monthNumber - 1, index + 1))
  return [...recorded, ...days.filter(day => day >= today).flatMap(day => calendar.trainingOn(day) ?? [])]
}

// As far as the panel lists them
const EVENT_WEEKS_AHEAD = 8

/** The trainings the shared calendar holds at `now`, the one under way included: its event stays. */
export const trainingEvents = (calendar: TrainingCalendar) => (now: Date) =>
  trainingsAhead(calendar)(new Date(now.getTime() - TRAINING_MS), EVENT_WEEKS_AHEAD).map(trainingEvent)

/** What `/status` and the panel's overview show of the next training: one reading, two renderings. */
export const trainingStatus = (calendar: TrainingCalendar, attendance: Pick<AttendanceMonitor, 'liveCount' | 'checksOf' | 'announcementOf'>, settings: Settings) =>
  async (now: Date): Promise<TrainingStatus> => {
    const training = calendar.nextTraining(now)
    const count = await attendance.liveCount(now)
    const id = typeof count === 'object' ? count.announcementId : attendance.announcementOf(training)
    const next = calendar.nextAnnouncement(now)
    const announcement = (): AnnouncementStatus => {
      if (id !== undefined) return { state: 'posted', id }
      if (count !== 'unreadable' && !settings().attendance.postsEnabled) return { state: 'off' }
      if (next.training.scheduledAt.getTime() === training.scheduledAt.getTime()) return { state: 'due', at: next.announcesAt }
      return { state: count === 'unreadable' ? 'unreadable' : 'missing' }
    }
    return {
      training,
      state: trainingState(calendar)(training),
      announcement: announcement(),
      count,
      checks: attendance.checksOf(training)
    }
  }

export type TrainingStatusReader = ReturnType<typeof trainingStatus>
