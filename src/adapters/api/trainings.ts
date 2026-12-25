import { readsOnly } from '#panel/application/permissions'
import { type PanelUser } from '#panel/domain/access'
import { type AuditLog } from '#panel/ports'
import { type Announcer } from '#training/application/announcer'
import { type AttendanceMonitor } from '#training/application/attendance'
import { type attendanceYear, type hasJoined } from '#training/application/attendanceHistory'
import { type ExtraTrainings } from '#training/application/extraTrainings'
import { type OverrideResult, type TrainingOverrides } from '#training/application/overrides'
import { type TrainingStatusReader, type trainingState, type trainingsAhead, type trainingsOfMonth } from '#training/application/status'
import { type Training } from '#training/domain/calendar'
import type { BotConfig, Settings } from '#config/env'
import { messageUrl } from '#shared/chat'
import { formatTime } from '#shared/formatters'
import { atTime } from '#shared/time'
import { apiFor, readApiFor, refusal, unlessRefused } from '#adapters/api/procedures'

// The trainings page's reach
const WEEKS_AHEAD = 8

const panelApi = readApiFor('usePanel')
const trainingsReadApi = readApiFor('manageTrainings')
const trainingsApi = apiFor('manageTrainings')

export interface TrainingDeps {
  config: Pick<BotConfig, 'telegram'>;
  settings: Settings;
  status: TrainingStatusReader;
  stateOf: ReturnType<typeof trainingState>;
  trainingsAhead: ReturnType<typeof trainingsAhead>;
  trainingsOfMonth: ReturnType<typeof trainingsOfMonth>;
  attendance: Pick<AttendanceMonitor, 'announcementSent' | 'liveCount'>;
  announceOnce: Announcer['announceOnce'];
  overrides: Pick<TrainingOverrides, 'cancel' | 'move' | 'undo'>;
  extras: ExtraTrainings;
  audit: AuditLog;
  attendanceYear: ReturnType<typeof attendanceYear>;
  hasJoined: ReturnType<typeof hasJoined>;
}

/** A training as the panel shows it. */
export const shownTraining = (training: Training, stateOf: TrainingDeps['stateOf']) => ({
  scheduledAt: training.scheduledAt, startsAt: training.startsAt, location: training.location, season: training.season, state: stateOf(training), ...(training.title !== undefined && { title: training.title })
})

export const trainingProcedures = ({ config, settings, stateOf, trainingsAhead, trainingsOfMonth, attendance, announceOnce, overrides, extras, audit, attendanceYear }: TrainingDeps) => {
  const shown = (training: Training) => shownTraining(training, stateOf)

  /** A change is audited, then shown. */
  const changed = async (action: string, user: PanelUser, outcome: OverrideResult, now: Date) => {
    const result = unlessRefused(outcome)
    await audit({ at: now, user, action, before: shown(result.before), after: shown(result.training) })
    return { training: shown(result.training), teamTold: result.teamTold }
  }

  return {
    trainings: trainingsReadApi.trainings.handler(async ({ context: { user } }) => {
      const now = new Date()
      return await Promise.all(trainingsAhead(now, WEEKS_AHEAD).map(async training => {
        // A guest gets no name (DOT-014)
        const listed = { ...shown(training), changedBy: readsOnly(user) ? undefined : training.changedBy, cancelReason: training.cancelReason }
        const id = await attendance.announcementSent(training)
        if (id === undefined) return { ...listed, announced: null, announceable: !training.cancelled }
        const count = training.cancelled ? undefined : await attendance.liveCount(now, training)
        const announced = { link: messageUrl(config.telegram.teamChat, id), count: typeof count === 'object' ? count.count : undefined, threshold: training.minAttendance }
        return { ...listed, announced, announceable: false }
      }))
    }),

    monthTrainings: panelApi.monthTrainings.handler(async ({ input: { month } }) => await trainingsOfMonth(month, new Date())),

    sharedCalendarLink: panelApi.sharedCalendarLink.handler(() => settings().sharedCalendarLink ?? null),

    announceTraining: trainingsApi.announceTraining.handler(async ({ input: { scheduledAt }, context: { user } }) => {
      const now = new Date()
      const training = trainingsAhead(now, WEEKS_AHEAD).find(ahead => ahead.scheduledAt.getTime() === scheduledAt.getTime())
      if (!training) throw refusal(`there is no training then in the next ${WEEKS_AHEAD} weeks`)
      const posts = await announceOnce(training, now)
      if (posts.announcement.status === 'skipped') throw refusal(posts.announcement.reason)
      if (posts.announcement.status === 'sent') await audit({ at: now, user, action: 'announceTraining', before: shown(training), after: { ...shown(training), posts } })
      return posts
    }),

    cancelTraining: trainingsApi.cancelTraining.handler(async ({ input: { scheduledAt, reason }, context: { user } }) => {
      const now = new Date()
      return await changed('cancelTraining', user, await overrides.cancel(scheduledAt, { changedBy: user.name, cancelReason: reason ?? undefined }, now), now)
    }),

    moveTraining: trainingsApi.moveTraining.handler(async ({ input: { scheduledAt, time, location, title }, context: { user } }) => {
      const now = new Date()
      const [hour, minute] = time?.split(':').map(Number) ?? []
      const startsAt = time === undefined ? undefined : atTime(scheduledAt, { hour, minute })
      return await changed('moveTraining', user, await overrides.move(scheduledAt, { startsAt, location, title }, user.name, now), now)
    }),

    undoOverride: trainingsApi.undoOverride.handler(async ({ input: { scheduledAt }, context: { user } }) => {
      const now = new Date()
      return await changed('undoOverride', user, await overrides.undo(scheduledAt, now), now)
    }),

    usualTraining: trainingsReadApi.usualTraining.handler(({ input: { date } }) => {
      const { time, location } = extras.usualOn(new Date(`${date}T00:00`))
      return { time: formatTime(time), location }
    }),

    addTraining: trainingsApi.addTraining.handler(async ({ input: { date, time, location }, context: { user } }) => {
      const now = new Date()
      const result = unlessRefused(await extras.add({ trainingAt: new Date(`${date}T${time}`), location }, now))
      const training = shown(result.training)
      await audit({ at: now, user, action: 'addTraining', before: undefined, after: training })
      return { training }
    }),

    // Only ever the caller's own: no input names a member, and a guest is none
    attendance: panelApi.attendance.handler(async ({ input: { year }, context: { user } }) => await attendanceYear(year, readsOnly(user) ? undefined : user.telegramId))
  }
}
