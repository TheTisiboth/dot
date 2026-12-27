import { type QuizFlagStore } from '#quiz/ports'
import { type Database } from './database'

/** The players' flags on quiz questions, kept in the QuizFlag table. */
export const quizFlags = (database: Database): QuizFlagStore => ({
  async record({ questionId, reason, flaggedAt }, telegramId) {
    await database.quizFlag.upsert({
      where: { questionId_telegramId: { questionId, telegramId } },
      create: { questionId, telegramId, reason, flaggedAt },
      update: { reason, flaggedAt }
    })
  },

  remove: async (questionId, telegramId) => (await database.quizFlag.deleteMany({ where: { questionId, telegramId } })).count > 0,

  flags: async () => await database.quizFlag.findMany({ orderBy: { flaggedAt: 'desc' }, select: { questionId: true, reason: true, flaggedAt: true } }),

  ofQuestion: async (questionId, viewerId) => (await database.quizFlag.findMany({ where: { questionId }, orderBy: { flaggedAt: 'desc' } }))
    .map(({ telegramId, ...flag }) => ({ ...flag, mine: telegramId === viewerId }))
})
