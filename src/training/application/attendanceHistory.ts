import { type TrainingCalendar } from '#training/domain/calendar'
import { archivedAttendance, attendanceRecord, attendanceSummary, memberAttendance } from '#training/domain/attendanceHistory'
import type { BotConfig } from '#config/env'
import { type ChatTarget } from '#shared/chat'
import { log } from '#shared/logger'
import { hoursBefore } from '#shared/time'
import { type AttendanceArchive, type AttendanceStore, type OverrideStore } from '#training/ports'

// After the start, so a 👍 given late still counts
const RECORD_DELAY_HOURS = 3

interface AttendanceHistoryDeps {
  config: Pick<BotConfig, 'telegram'>;
  calendar: TrainingCalendar;
  overrides: Pick<OverrideStore, 'all'>;
  store: AttendanceStore;
  archive: Pick<AttendanceArchive, 'getAnnouncements'>;
}

/**
 * Records each training's attendance 3h after its start, from its stored posts, before the purge
 * deletes them; a training cancelled by an admin too, announced or not. While the history is
 * empty, the chats are read back first, so it reaches back to the bot's first announcement.
 * Never throws: what a failed run left, the next one records.
 */
export const recordAttendance = ({ config, calendar, overrides, store, archive }: AttendanceHistoryDeps) => async (now: Date): Promise<void> => {
  const { teamChat } = config.telegram
  const startedBy = hoursBefore(now, RECORD_DELAY_HOURS)
  try {
    if (await store.isEmpty()) {
      const imported = archivedAttendance(calendar, await archive.getAnnouncements(teamChat), startedBy)
      log.bot(`Attendance history imported from the chats: ${await store.record(imported)} trainings`)
    }

    const announced = await store.unrecorded(teamChat, startedBy)
    const cancelledUnannounced = overrides.all()
      .filter(({ cancelled, trainingAt }) => cancelled && trainingAt <= startedBy && !announced.some(training => training.trainingAt.getTime() === trainingAt.getTime()))
      .map(({ trainingAt }) => ({ trainingAt, thumbsUp: 0 }))

    const records = [...announced, ...cancelledUnannounced].flatMap(({ trainingAt, thumbsUp }) => {
      const training = calendar.pastTrainingAt(trainingAt)
      // shortcut: a training moved later is recorded at the next run 3h after its new start, its 👍 read then
      return training.startsAt <= startedBy ? [attendanceRecord(training, thumbsUp)] : []
    })
    const written = await store.record(records)
    if (written > 0) log.scheduler(`📊 Attendance recorded: ${written} trainings`)
  } catch (error) {
    log.error('Recording attendance - the next run catches up', error)
  }
}

/** The attendance of `year` for the panel's chart: its records, its summary, and which years have any; with `telegramId`, what that member joined too. */
export const attendanceYear = (store: Pick<AttendanceStore, 'all' | 'joinedBy'>, teamChat: ChatTarget) => async (year: number, telegramId?: string) => {
  const all = await store.all()
  const joined = telegramId === undefined ? undefined : await store.joinedBy(teamChat, telegramId)
  const records = all
    .filter(({ trainingAt }) => trainingAt.getFullYear() === year)
    .map(record => ({ ...record, joined: joined?.get(record.trainingAt.getTime()) ?? null }))
  return {
    years: [...new Set(all.map(({ trainingAt }) => trainingAt.getFullYear()))], records,
    summary: attendanceSummary(records), mine: joined ? memberAttendance(records) : null
  }
}
