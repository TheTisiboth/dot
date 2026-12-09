import { type Database, inChat } from './database'
import { type TrainingHistory, type TrainingStore } from '#training/ports'

/** The training posts the bot sent, kept in the TrainingMessage table: found by what they are, not by markers. The 👍 count stays on MTProto. */
export const sentPosts = (database: Database): Omit<TrainingHistory, 'getThumbsUpCount'> & TrainingStore => ({
  async findAnnouncement(chat, trainingAt) {
    const announcement = await database.trainingMessage.findFirst({
      where: { ...inChat(chat), trainingAt, post: 'announcement' },
      orderBy: { sentAt: 'desc' },
      select: { messageId: true }
    })
    return announcement?.messageId
  },

  async hasAttendanceReminder(chat, announcementId) {
    const announcement = await database.trainingMessage.findUnique({ where: { chatId_messageId: { chatId: chat.chatId, messageId: announcementId } } })
    if (!announcement) return false
    return await database.trainingMessage.count({ where: { ...inChat(chat), trainingAt: announcement.trainingAt, post: 'attendanceReminder' } }) > 0
  },

  async hasCancellationNotice(chat, since) {
    return await database.trainingMessage.count({ where: { ...inChat(chat), post: 'cancellationNotice', sentAt: { gte: since } } }) > 0
  },

  async recordSent(chat, sent) {
    await database.trainingMessage.create({ data: { ...inChat(chat), ...sent } })
  },

  async deleteTrainingsBefore(cutoff) {
    const { count } = await database.trainingMessage.deleteMany({ where: { trainingAt: { lt: cutoff } } })
    return count
  },

  async countTrainingsBefore(cutoff) {
    return await database.trainingMessage.count({ where: { trainingAt: { lt: cutoff } } })
  }
})
