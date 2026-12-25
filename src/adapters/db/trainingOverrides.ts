import { type Database } from '#adapters/db/database'
import { type OverrideStore } from '#training/ports'
import { type TrainingOverride } from '#training/domain/overrides'

type Row = Awaited<ReturnType<Database['trainingOverride']['findMany']>>[number]

const toOverride = ({ trainingAt, cancelled, startsAt, locationName, locationUrl, changedBy, cancelReason, title }: Row): TrainingOverride => ({
  trainingAt,
  cancelled,
  ...(startsAt && { startsAt }),
  ...(locationName !== null && { location: { name: locationName, ...(locationUrl !== null && { url: locationUrl }) } }),
  ...(changedBy !== null && { changedBy }),
  ...(cancelReason !== null && { cancelReason }),
  ...(title !== null && { title })
})

const toRow = ({ trainingAt, cancelled, startsAt, location, changedBy, cancelReason, title }: TrainingOverride) => ({
  trainingAt,
  cancelled,
  startsAt: startsAt ?? null,
  locationName: location?.name ?? null,
  locationUrl: location?.url ?? null,
  changedBy: changedBy ?? null,
  cancelReason: cancelReason ?? null,
  title: title ?? null
})

const sameTraining = (trainingAt: Date) => (override: TrainingOverride) => override.trainingAt.getTime() === trainingAt.getTime()

/**
 * The training overrides, read once at start, then served from memory: the bot is their only
 * writer (DOT-014). Rows the weekly purge deletes stay in memory until the next start: they
 * name past trainings, which nothing asks about.
 */
export const trainingOverrides = (database: Database): OverrideStore & { load: () => Promise<void> } => {
  let current: TrainingOverride[] = []

  return {
    async load() {
      current = (await database.trainingOverride.findMany()).map(toOverride)
    },

    all: () => current,

    async save(override) {
      const row = toRow(override)
      await database.trainingOverride.upsert({ where: { trainingAt: row.trainingAt }, create: row, update: row })
      current = [...current.filter(existing => !sameTraining(override.trainingAt)(existing)), override]
    },

    async remove(trainingAt) {
      await database.trainingOverride.deleteMany({ where: { trainingAt } })
      current = current.filter(existing => !sameTraining(trainingAt)(existing))
    }
  }
}
