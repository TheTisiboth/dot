import { type Database, inChat } from '#adapters/db/database'
import { type TrainingHistory, type TrainingStore } from '#training/ports'

/** The training posts the bot sent, kept in the TrainingMessage table, and the reactions to them. */
export const sentPosts = (database: Database): TrainingHistory & TrainingStore => ({
  async getThumbsUpCount({ chatId }, messageId) {
    return await database.messageReaction.count({ where: { chatId, messageId, thumbsUp: true } })
  },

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

  async hasSent(chat, trainingAt, post) {
    return await database.trainingMessage.count({ where: { ...inChat(chat), trainingAt, post } }) > 0
  },

  async recordSent(chat, sent) {
    await database.trainingMessage.create({ data: { ...inChat(chat), ...sent } })
  },

  async recordReaction({ chatId }, { messageId, actor, thumbsUp }) {
    const post = { chatId, messageId }
    // Reactions to any other message of the chat (discussion) are not kept
    if (!await database.trainingMessage.findUnique({ where: { chatId_messageId: post }, select: { messageId: true } })) return
    await database.messageReaction.upsert({ where: { chatId_messageId_actor: { ...post, actor } }, create: { ...post, actor, thumbsUp }, update: { thumbsUp } })
  },

  // Their reactions go with them: the foreign key cascades. Overrides and extra trainings are training rows too (DOT-012)
  async deleteTrainingsBefore(cutoff) {
    const before = { trainingAt: { lt: cutoff } }
    const [{ count }] = await database.$transaction([
      database.trainingMessage.deleteMany({ where: before }),
      database.trainingOverride.deleteMany({ where: before }),
      database.extraTraining.deleteMany({ where: before })
    ])
    return count
  },

  async countTrainingsBefore(cutoff) {
    return await database.trainingMessage.count({ where: { trainingAt: { lt: cutoff } } })
  }
})
