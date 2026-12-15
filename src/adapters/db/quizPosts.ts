import { type Database, inChat } from './database'
import { type QuizHistory, type QuizStore } from '#quiz/ports'

const NEWEST_FIRST = [{ postedAt: 'desc' as const }, { messageId: 'desc' as const }]

/** The quiz history and its writes, kept in the QuizPost table. */
export const quizPosts = (database: Database): QuizHistory & QuizStore => ({
  async getAskedQuizIds(chat) {
    const posts = await database.quizPost.findMany({ where: inChat(chat), orderBy: NEWEST_FIRST, select: { questionId: true } })
    return posts.map(post => post.questionId)
  },

  async getLatestQuiz(chat) {
    const post = await database.quizPost.findFirst({ where: inChat(chat), orderBy: NEWEST_FIRST })
    return post ? { messageId: post.messageId, questionId: post.questionId, postedAt: post.postedAt, answered: post.answeredAt !== null } : undefined
  },

  async recordPost(chat, post) {
    await database.quizPost.create({ data: { ...inChat(chat), ...post } })
  },

  async recordAnswer(chat, quizMessageId, answeredAt) {
    await database.quizPost.updateMany({ where: { ...inChat(chat), messageId: quizMessageId }, data: { answeredAt } })
  },

  async posts(chat) {
    const posts = await database.quizPost.findMany({ where: inChat(chat), orderBy: NEWEST_FIRST })
    return posts.map(({ messageId, questionId, postedAt, answeredAt, pollId, voters, correct }) => ({
      messageId, questionId, postedAt, ...(answeredAt && { answeredAt }), ...(pollId && { pollId }),
      ...(voters !== null && correct !== null && { votes: { voters, correct } })
    }))
  },

  async recordVotes({ pollId, voters, correct }) {
    await database.quizPost.updateMany({ where: { pollId }, data: { voters, correct } })
  },

  async recordPoll(chat, messageId, { pollId, voters, correct }) {
    await database.quizPost.updateMany({ where: { ...inChat(chat), messageId }, data: { pollId, voters, correct } })
  },

  async isEmpty(chat) {
    return await database.quizPost.count({ where: inChat(chat) }) === 0
  },

  async importPosts(chat, posts) {
    // Checked again here: the bot may have posted since isEmpty
    return await database.$transaction(async tx => {
      if (await tx.quizPost.count({ where: inChat(chat) }) > 0) return 0
      const { count } = await tx.quizPost.createMany({ data: posts.map(post => ({ ...inChat(chat), ...post })) })
      return count
    })
  }
})
