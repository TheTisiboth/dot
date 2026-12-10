import { type Database, inChat } from './database'
import { type AttendanceStore } from '#training/ports'

/** The TrainingAttendance table: one row per past training, never purged (DOT-012). */
export const attendanceHistory = (database: Database): AttendanceStore => {
  const recordedAmong = async (dates: Date[]): Promise<Set<number>> => new Set(
    (await database.trainingAttendance.findMany({ where: { trainingAt: { in: dates } }, select: { trainingAt: true } })).map(({ trainingAt }) => trainingAt.getTime())
  )

  return {
    isEmpty: async () => await database.trainingAttendance.count() === 0,

    all: async () => await database.trainingAttendance.findMany({ orderBy: { trainingAt: 'asc' } }),

    async record(records) {
      const recorded = await recordedAmong(records.map(({ trainingAt }) => trainingAt))
      const fresh = records.filter(({ trainingAt }) => !recorded.has(trainingAt.getTime()))
      await database.trainingAttendance.createMany({ data: fresh })
      return fresh.length
    },

    async unrecorded(teamChat, trainerChat, before) {
      const announcements = await database.trainingMessage.findMany({
        where: { ...inChat(teamChat), post: 'announcement', trainingAt: { lte: before } },
        // Newest first: a re-sent announcement is the one the team reacts to
        orderBy: { sentAt: 'desc' },
        select: { trainingAt: true, _count: { select: { reactions: { where: { thumbsUp: true } } } } }
      })
      const dates = announcements.map(({ trainingAt }) => trainingAt)
      const recorded = await recordedAmong(dates)
      const notices = new Set((await database.trainingMessage.findMany({
        where: { ...inChat(trainerChat), post: 'cancellationNotice', trainingAt: { in: dates } }, select: { trainingAt: true }
      })).map(({ trainingAt }) => trainingAt.getTime()))

      const unrecorded = new Map<number, { trainingAt: Date; thumbsUp: number; cancellationSent: boolean }>()
      for (const { trainingAt, _count } of announcements) {
        const key = trainingAt.getTime()
        if (recorded.has(key) || unrecorded.has(key)) continue
        unrecorded.set(key, { trainingAt, thumbsUp: _count.reactions, cancellationSent: notices.has(key) })
      }
      return [...unrecorded.values()]
    }
  }
}
