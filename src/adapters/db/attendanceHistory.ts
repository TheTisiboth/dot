import { type Database, inChat } from './database'
import { memberActor } from '#training/domain/reaction'
import { type AttendanceStore } from '#training/ports'

/** The TrainingAttendance table: one row per past training, never purged (DOT-012). */
export const attendanceHistory = (database: Database): AttendanceStore => {
  const recordedAmong = async (dates: Date[]): Promise<Set<number>> => new Set(
    (await database.trainingAttendance.findMany({ where: { trainingAt: { in: dates } }, select: { trainingAt: true } })).map(({ trainingAt }) => trainingAt.getTime())
  )

  return {
    isEmpty: async () => await database.trainingAttendance.count() === 0,

    all: async () => await database.trainingAttendance.findMany({ orderBy: { trainingAt: 'asc' } }),

    async withoutAnnouncement(teamChat, since) {
      const recorded = await database.trainingAttendance.findMany({ where: { trainingAt: { gte: since }, outcome: { not: 'cancelled' } }, orderBy: { trainingAt: 'asc' }, select: { trainingAt: true } })
      const announced = await database.trainingMessage.findMany({ where: { ...inChat(teamChat), post: 'announcement', trainingAt: { gte: since } }, select: { trainingAt: true } })
      const known = new Set(announced.map(({ trainingAt }) => trainingAt.getTime()))
      return recorded.map(({ trainingAt }) => trainingAt).filter(trainingAt => !known.has(trainingAt.getTime()))
    },

    async joinedBy(teamChat, telegramId) {
      const announcements = await database.trainingMessage.findMany({
        where: { ...inChat(teamChat), post: 'announcement' },
        // Newest last, so a re-sent announcement wins, as in `unrecorded`
        orderBy: { sentAt: 'asc' },
        select: { trainingAt: true, reactions: { where: { actor: memberActor(telegramId), thumbsUp: true }, select: { actor: true } } }
      })
      return new Map(announcements.map(({ trainingAt, reactions }) => [trainingAt.getTime(), reactions.length > 0]))
    },

    async record(records) {
      const recorded = await recordedAmong(records.map(({ trainingAt }) => trainingAt))
      const fresh = records.filter(({ trainingAt }) => !recorded.has(trainingAt.getTime()))
      await database.trainingAttendance.createMany({ data: fresh })
      return fresh.length
    },

    async unrecorded(teamChat, before) {
      const announcements = await database.trainingMessage.findMany({
        where: { ...inChat(teamChat), post: 'announcement', trainingAt: { lte: before } },
        // Newest first: a re-sent announcement is the one the team reacts to
        orderBy: { sentAt: 'desc' },
        select: { trainingAt: true, _count: { select: { reactions: { where: { thumbsUp: true } } } } }
      })
      const recorded = await recordedAmong(announcements.map(({ trainingAt }) => trainingAt))

      const unrecorded = new Map<number, { trainingAt: Date; thumbsUp: number }>()
      for (const { trainingAt, _count } of announcements) {
        const key = trainingAt.getTime()
        if (recorded.has(key) || unrecorded.has(key)) continue
        unrecorded.set(key, { trainingAt, thumbsUp: _count.reactions })
      }
      return [...unrecorded.values()]
    }
  }
}
