import { retentionCutoff } from '#training/domain/retention'
import { type TrainingStore } from '#training/ports'
import { formatDateLocale } from '#shared/formatters'
import { log } from '#shared/logger'

/**
 * The training rows past their retention: deleted, or only counted while the purge is off (a dry
 * run). Never throws: a failed run is logged, and the next one deletes what this one left.
 */
export const purgeExpiredTrainings = async (
  store: Pick<TrainingStore, 'deleteTrainingsBefore' | 'countTrainingsBefore'>, now: Date, { enabled, retentionDays }: { enabled: boolean; retentionDays: number }
): Promise<void> => {
  const cutoff = retentionCutoff(now, retentionDays)
  const before = `trainings before ${formatDateLocale(cutoff)}`
  try {
    if (enabled) {
      log.scheduler(`🧹 Training rows purged: ${await store.deleteTrainingsBefore(cutoff)} (${before})`)
    } else {
      log.scheduler(`🧹 Training purge off, dry run: ${await store.countTrainingsBefore(cutoff)} rows would be deleted (${before})`)
    }
  } catch (error) {
    log.error('Purging training rows - the next run catches up', error)
  }
}
