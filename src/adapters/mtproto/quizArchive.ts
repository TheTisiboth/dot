import { type History, pollQuestion, repliesTo, sentAt } from './history'
import { parseQuizTag } from '#quiz/domain/tag'
import { type QuizArchive } from '#quiz/ports'

/** The past quizzes, read off the polls the bot sent. */
export const quizArchive = (history: History): QuizArchive => ({
  async getPostedQuizzes(chat) {
    const messages = await history.searchBotMessages(chat)

    return messages.flatMap(message => {
      const question = pollQuestion(message)
      const questionId = question && parseQuizTag(question)
      if (!questionId) return []
      const answer = messages.find(reply => repliesTo(reply, message.id))
      return [{ messageId: message.id, questionId, postedAt: sentAt(message), ...(answer && { answeredAt: sentAt(answer) }) }]
    })
  }
})
