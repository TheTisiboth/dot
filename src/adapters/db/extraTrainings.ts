import { type Database } from '#adapters/db/database'
import { type ExtraTrainingStore } from '#training/ports'
import { type ExtraTraining } from '#training/domain/extraTraining'

/** The extra trainings, read once at start, then served from memory, as the training overrides are. */
export const extraTrainings = (database: Database): ExtraTrainingStore & { load: () => Promise<void> } => {
  let current: ExtraTraining[] = []

  return {
    async load() {
      current = (await database.extraTraining.findMany()).map(({ trainingAt, locationName, locationUrl }) => ({
        trainingAt, location: { name: locationName, ...(locationUrl !== null && { url: locationUrl }) }
      }))
    },

    all: () => current,

    async add(extra) {
      const { trainingAt, location: { name, url } } = extra
      await database.extraTraining.create({ data: { trainingAt, locationName: name, locationUrl: url ?? null } })
      current = [...current, extra]
    }
  }
}
