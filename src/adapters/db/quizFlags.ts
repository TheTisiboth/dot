import { type QuizFlagStore } from '#quiz/ports'
import { type Database } from '#adapters/db/database'

/** The players' flags on quiz questions, kept in the QuizFlag table. */
export const quizFlags = (database: Database): QuizFlagStore => ({
  async record({ questionId, reason, flaggedAt }, telegramId) {
    await database.quizFlag.upsert({
      where: { questionId_telegramId: { questionId, telegramId } },
      create: { questionId, telegramId, reason, flaggedAt },
      update: { reason, flaggedAt }
    })
  },

  flags: async () => await database.quizFlag.findMany({ orderBy: { flaggedAt: 'desc' }, select: { questionId: true, reason: true, flaggedAt: true } })
})
