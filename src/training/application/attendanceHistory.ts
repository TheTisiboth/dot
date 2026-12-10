import { type TrainingCalendar } from '#training/domain/calendar'
import { archivedAttendance, attendanceRecord, attendanceSummary } from '#training/domain/attendanceHistory'
import type { BotConfig } from '#config/env'
import { log } from '#shared/logger'
import { type AttendanceArchive, type AttendanceStore, type OverrideStore } from '#training/ports'

interface AttendanceHistoryDeps {
  config: Pick<BotConfig, 'telegram'>;
  calendar: TrainingCalendar;
  overrides: Pick<OverrideStore, 'all'>;
  store: AttendanceStore;
  archive: AttendanceArchive;
}

/**
 * Records each training's attendance once it started, from its stored posts, before the purge
 * deletes them; a training cancelled by an admin too, announced or not. While the history is
 * empty, the chats are read back first, so it reaches back to the bot's first announcement.
 * Never throws: what a failed run left, the next one records.
 */
export const recordAttendance = ({ config, calendar, overrides, store, archive }: AttendanceHistoryDeps) => async (now: Date): Promise<void> => {
  const { teamChat, trainerChat } = config.telegram
  try {
    if (await store.isEmpty()) {
      const imported = archivedAttendance(calendar, await archive.getAnnouncements(teamChat), await archive.getCancellationNotices(trainerChat), now)
      log.bot(`Attendance history imported from the chats: ${await store.record(imported)} trainings`)
    }

    const announced = await store.unrecorded(teamChat, trainerChat, now)
    const cancelledUnannounced = overrides.all()
      .filter(({ cancelled, trainingAt }) => cancelled && trainingAt <= now && !announced.some(facts => facts.trainingAt.getTime() === trainingAt.getTime()))
      .map(({ trainingAt }) => ({ trainingAt, thumbsUp: 0, cancellationSent: false }))

    const records = [...announced, ...cancelledUnannounced].flatMap(({ trainingAt, ...facts }) => {
      const training = calendar.trainingStartingAt(trainingAt)
      // shortcut: a training moved later is recorded at the next run after its new start, its 👍 read then
      return training && training.startsAt <= now ? [attendanceRecord(training, facts)] : []
    })
    const written = await store.record(records)
    if (written > 0) log.scheduler(`📊 Attendance recorded: ${written} trainings`)
  } catch (error) {
    log.error('Recording attendance - the next run catches up', error)
  }
}

/** The attendance of `year` for the panel's chart: its records, its summary, and which years have any. */
export const attendanceYear = (store: Pick<AttendanceStore, 'all'>) => async (year: number) => {
  const all = await store.all()
  const records = all.filter(({ trainingAt }) => trainingAt.getFullYear() === year)
  return { years: [...new Set(all.map(({ trainingAt }) => trainingAt.getFullYear()))], records, summary: attendanceSummary(records) }
}
