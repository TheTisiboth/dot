import { buildQuizPost } from '#quiz/domain/post'
import { buildAnswer } from '#quiz/domain/answer'
import { type BankQuestion, type QuizQuestion } from '#quiz/domain/question'
import { type ChatTarget } from '#shared/chat'
import { type Buttons, type Messenger, type SentPoll } from '#quiz/ports'

export interface QuizPublisher {
  /** Image, then the long question text if any, then the poll: each one replying to the previous. Resolves to the poll. */
  post: (chat: ChatTarget, question: QuizQuestion) => Promise<SentPoll>;
  /** The answer behind a spoiler, replying to the poll, `buttons` under it. The poll stays open: whoever reads the chat later can still vote. */
  answer: (chat: ChatTarget, question: BankQuestion, quizMessageId: number, buttons?: Buttons) => Promise<void>;
  /** The question and its answer right away (used by /quiz_preview and /quiz). */
  preview: (chat: ChatTarget, question: BankQuestion, buttons?: Buttons) => Promise<void>;
}

/** Sends quiz questions and answers where it is told: what to send and when is the service's call. `flagButtons`, if any, go under each poll. */
export const quizPublisher = (messenger: Messenger, flagButtons?: (questionId: string) => Buttons): QuizPublisher => {
  const post: QuizPublisher['post'] = async (chat, question) => {
    const { intro, poll, options, correctOptionId } = buildQuizPost(question)
    const to = messenger(chat)

    let replyTo = question.image ? await to.photo(question.image) : undefined
    if (intro) replyTo = await to.plain(intro, { replyTo })
    return await to.poll(poll, options, { correctOptionId, replyTo, buttons: flagButtons?.(question.id) })
  }

  const answer: QuizPublisher['answer'] = async (chat, question, quizMessageId, buttons) => {
    const html = buildAnswer(question, question.source)
    const to = messenger(chat)
    if (question.answerImage) {
      await to.photo(question.answerImage, { caption: html, spoiler: true, replyTo: quizMessageId, buttons })
    } else {
      await to.text(html, { replyTo: quizMessageId, linkPreview: false, buttons })
    }
  }

  return {
    post,
    answer,
    preview: async (chat, question, buttons) => { await answer(chat, question, (await post(chat, question)).messageId, buttons) }
  }
}
