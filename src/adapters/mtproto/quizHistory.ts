import { type Api } from 'telegram'
import { type History, SEARCH_PAGE_SIZE, pollQuestion, repliesTo, sentAt } from './history'
import { parseQuizTag } from '#quiz/domain/tag'
import { type QuizArchive, type QuizHistory } from '#quiz/ports'

const quizIdOf = (message: Api.Message): string | undefined => {
  const question = pollQuestion(message)
  return question ? parseQuizTag(question) : undefined
}

/** The quiz history, read off the polls the bot sent. */
export const quizHistory = (history: History): QuizHistory & QuizArchive => ({
  /** Ids of the quiz questions already posted, newest first. */
  async getAskedQuizIds(chat) {
    const messages = await history.searchBotMessages(chat)

    return messages.flatMap(message => {
      const id = quizIdOf(message)
      return id ? [id] : []
    })
  },

  /**
   * The newest quiz poll, and whether the bot already replied to it (the answer). Found from the
   * history, so a restart loses neither the poll nor the fact it was answered.
   */
  async getLatestQuiz(chat) {
    // Recent enough: the poll is the newest quiz, and its answer comes right after it
    const messages = await history.searchBotMessages(chat, { maxMessages: SEARCH_PAGE_SIZE })
    for (const message of messages) {
      const questionId = quizIdOf(message)
      if (!questionId) continue

      return {
        messageId: message.id,
        questionId,
        postedAt: sentAt(message),
        answered: messages.some(reply => repliesTo(reply, message.id))
      }
    }

    return undefined
  },

  async getPostedQuizzes(chat) {
    const messages = await history.searchBotMessages(chat)

    return messages.flatMap(message => {
      const questionId = quizIdOf(message)
      if (!questionId) return []
      const answer = messages.find(reply => repliesTo(reply, message.id))
      return [{ messageId: message.id, questionId, postedAt: sentAt(message), ...(answer && { answeredAt: sentAt(answer) }) }]
    })
  }
})
