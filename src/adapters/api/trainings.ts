import { can } from '#panel/application/permissions'
import { type PanelUser } from '#panel/domain/access'
import { type AuditLog } from '#panel/ports'
import { type attendanceYear } from '#training/application/attendanceHistory'
import { type OverrideResult, type TrainingOverrides } from '#training/application/overrides'
import { type TrainingStatusReader, type trainingState, type trainingsAhead } from '#training/application/status'
import { type Training } from '#training/domain/calendar'
import type { BotConfig } from '#config/env'
import { messageUrl } from '#shared/chat'
import { atTime } from '#shared/time'
import { apiFor, refusal } from './procedures'

// The trainings page's reach
const WEEKS_AHEAD = 8

const panelApi = apiFor('usePanel')
const readApi = apiFor('seeTrainings')
const trainingsApi = apiFor('manageTrainings')

export interface TrainingDeps {
  config: Pick<BotConfig, 'telegram'>;
  status: TrainingStatusReader;
  stateOf: ReturnType<typeof trainingState>;
  trainingsAhead: ReturnType<typeof trainingsAhead>;
  overrides: Pick<TrainingOverrides, 'cancel' | 'move' | 'undo'>;
  audit: AuditLog;
  attendanceYear: ReturnType<typeof attendanceYear>;
  /** Whether the team chat's history can be read: the live count needs it. */
  historyReadable: () => boolean;
}

/** A training as the panel shows it. */
export const shownTraining = (training: Training, stateOf: TrainingDeps['stateOf']) => ({
  scheduledAt: training.scheduledAt, startsAt: training.startsAt, location: training.location, season: training.season, state: stateOf(training)
})

export const trainingProcedures = ({ config, status, stateOf, trainingsAhead, overrides, audit, attendanceYear, historyReadable }: TrainingDeps) => {
  const shown = (training: Training) => shownTraining(training, stateOf)

  /** A change is audited, then shown. */
  const changed = async (action: string, user: PanelUser, result: OverrideResult, now: Date) => {
    if ('refused' in result) throw refusal(result.refused)
    await audit({ at: now, user, action, before: shown(result.before), after: shown(result.training) })
    return { training: shown(result.training), teamTold: result.teamTold }
  }

  return {
    trainings: readApi.trainings.handler(async ({ context: { user } }) => {
      const now = new Date()
      const { training: next, announcement, count } = await status(historyReadable(), now)
      return trainingsAhead(now, WEEKS_AHEAD).map(training => {
        const isNext = training.scheduledAt.getTime() === next.scheduledAt.getTime()
        const announced = isNext && announcement.state === 'posted'
          ? { link: can(user, 'seeTeam') ? messageUrl(config.telegram.teamChat, announcement.id) : undefined, count: typeof count === 'object' ? count.count : undefined, threshold: training.minAttendance }
          : null
        return { ...shown(training), announced }
      })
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

    attendance: panelApi.attendance.handler(async ({ input: { year } }) => await attendanceYear(year))
  }
}
