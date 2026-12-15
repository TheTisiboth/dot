import { type Training, type TrainingCalendar } from '#training/domain/calendar'
import { type ExtraTraining } from '#training/domain/extraTraining'
import { type ExtraTrainingStore } from '#training/ports'
import { type TrainingLocation } from '#config/env'
import { formatDateTimeLocale, formatDay } from '#shared/formatters'
import { log } from '#shared/logger'
import { type TimeOfDay } from '#shared/time'

interface ExtraTrainingDeps {
  calendar: TrainingCalendar;
  store: ExtraTrainingStore;
  /** Registers the announcement crons anew: an extra training has its own time. */
  practiceTimesChanged: () => Promise<void>;
}

export type ExtraTrainings = ReturnType<typeof extraTrainings>

/** One-off trainings, added from the panel. */
export const extraTrainings = ({ calendar, store, practiceTimesChanged }: ExtraTrainingDeps) => ({
  /** What an extra training on `day` starts from: its season's place, and the time of the season's first weekly training. */
  usualOn: (day: Date): { time: TimeOfDay; location: TrainingLocation } => {
    const { practices: [{ time }], location } = calendar.seasonConfigOn(day)
    return { time, location }
  },

  /** Adds `extra`, or says why not: one training a day, and still ahead. */
  add: async (extra: ExtraTraining, now: Date): Promise<{ refused: string } | { training: Training }> => {
    const { trainingAt } = extra
    if (trainingAt <= now) return { refused: 'that start is already past' }
    if (calendar.trainingOn(trainingAt)) return { refused: `there is already a training on ${formatDay(trainingAt)}, change that one instead` }

    await store.add(extra)
    await practiceTimesChanged()
    log.scheduler(`➕ Extra training added: ${formatDateTimeLocale(trainingAt)} at ${extra.location.name}`)
    return { training: calendar.pastTrainingAt(trainingAt) }
  }
})
