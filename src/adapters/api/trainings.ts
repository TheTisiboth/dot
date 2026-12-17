import { readsOnly } from '#panel/application/permissions'
import { type PanelUser } from '#panel/domain/access'
import { type AuditLog } from '#panel/ports'
import { type Announcer } from '#training/application/announcer'
import { type AttendanceMonitor } from '#training/application/attendance'
import { type attendanceYear } from '#training/application/attendanceHistory'
import { type ExtraTrainings } from '#training/application/extraTrainings'
import { type OverrideResult, type TrainingOverrides } from '#training/application/overrides'
import { type TrainingStatusReader, type trainingState, type trainingsAhead } from '#training/application/status'
import { type Training } from '#training/domain/calendar'
import type { BotConfig } from '#config/env'
import { messageUrl } from '#shared/chat'
import { formatTime } from '#shared/formatters'
import { atTime } from '#shared/time'
import { apiFor, readApiFor, refusal } from './procedures'

// The trainings page's reach
const WEEKS_AHEAD = 8

const panelApi = readApiFor('usePanel')
const trainingsReadApi = readApiFor('manageTrainings')
const trainingsApi = apiFor('manageTrainings')

export interface TrainingDeps {
  config: Pick<BotConfig, 'telegram'>;
  status: TrainingStatusReader;
  stateOf: ReturnType<typeof trainingState>;
  trainingsAhead: ReturnType<typeof trainingsAhead>;
  attendance: Pick<AttendanceMonitor, 'announcementSent' | 'liveCount'>;
  /** Undefined while the chat history is the store the bot relies on: it finds an announcement by its date, so one sent early could pass for another training's. */
  announceOnce: Announcer['announceOnce'] | undefined;
  overrides: Pick<TrainingOverrides, 'cancel' | 'move' | 'undo'>;
  extras: ExtraTrainings;
  audit: AuditLog;
  attendanceYear: ReturnType<typeof attendanceYear>;
  /** Whether the team chat's history can be read: the live count needs it. */
  historyReadable: () => boolean;
}

/** A training as the panel shows it. */
export const shownTraining = (training: Training, stateOf: TrainingDeps['stateOf']) => ({
  scheduledAt: training.scheduledAt, startsAt: training.startsAt, location: training.location, season: training.season, state: stateOf(training)
})

export const trainingProcedures = ({ config, stateOf, trainingsAhead, attendance, announceOnce, overrides, extras, audit, attendanceYear, historyReadable }: TrainingDeps) => {
  const shown = (training: Training) => shownTraining(training, stateOf)

  /** A change is audited, then shown. */
  const changed = async (action: string, user: PanelUser, result: OverrideResult, now: Date) => {
    if ('refused' in result) throw refusal(result.refused)
    await audit({ at: now, user, action, before: shown(result.before), after: shown(result.training) })
    return { training: shown(result.training), teamTold: result.teamTold }
  }

  return {
    trainings: trainingsReadApi.trainings.handler(async () => {
      const now = new Date()
      return await Promise.all(trainingsAhead(now, WEEKS_AHEAD).map(async training => {
        const id = await attendance.announcementSent(training)
        if (id === undefined) return { ...shown(training), announced: null, announceable: announceOnce !== undefined && !training.cancelled }
        const count = training.cancelled ? undefined : await attendance.liveCount(historyReadable(), now, training)
        const announced = { link: messageUrl(config.telegram.teamChat, id), count: typeof count === 'object' ? count.count : undefined, threshold: training.minAttendance }
        return { ...shown(training), announced, announceable: false }
      }))
    }),

    announceTraining: trainingsApi.announceTraining.handler(async ({ input: { scheduledAt }, context: { user } }) => {
      if (!announceOnce) throw refusal('the bot cannot announce early yet (DATABASE_PRIMARY is off)')
      const now = new Date()
      const training = trainingsAhead(now, WEEKS_AHEAD).find(ahead => ahead.scheduledAt.getTime() === scheduledAt.getTime())
      if (!training) throw refusal(`there is no training then in the next ${WEEKS_AHEAD} weeks`)
      const posts = await announceOnce(training, now)
      if (posts.announcement.status === 'skipped') throw refusal(posts.announcement.reason)
      if (posts.announcement.status === 'sent') await audit({ at: now, user, action: 'announceTraining', before: shown(training), after: { ...shown(training), posts } })
      return posts
    }),

    cancelTraining: trainingsApi.cancelTraining.handler(async ({ input: { scheduledAt }, context: { user } }) => {
      const now = new Date()
      return await changed('cancelTraining', user, await overrides.cancel(scheduledAt, now), now)
    }),

    moveTraining: trainingsApi.moveTraining.handler(async ({ input: { scheduledAt, time, location }, context: { user } }) => {
      const now = new Date()
      const [hour, minute] = time?.split(':').map(Number) ?? []
      const startsAt = time === undefined ? undefined : atTime(scheduledAt, { hour, minute })
      return await changed('moveTraining', user, await overrides.move(scheduledAt, { startsAt, location }, now), now)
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
      const result = await extras.add({ trainingAt: new Date(`${date}T${time}`), location }, now)
      if ('refused' in result) throw refusal(result.refused)
      const training = shown(result.training)
      await audit({ at: now, user, action: 'addTraining', before: undefined, after: training })
      return { training }
    }),

    // Only ever the caller's own: no input names a member, and a guest is none
    attendance: panelApi.attendance.handler(async ({ input: { year }, context: { user } }) => await attendanceYear(year, readsOnly(user) ? undefined : user.telegramId))
  }
}
