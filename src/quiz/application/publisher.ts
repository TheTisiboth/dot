import { buildQuizPost } from '#quiz/domain/post'
import { buildAnswer } from '#quiz/domain/answer'
import { findQuizBatch } from '#quiz/data'
import { type QuizBatch, type QuizQuestion } from '#quiz/domain/question'
import { type ChatTarget } from '#shared/chat'
import { type Buttons, type Messenger } from '#quiz/ports'

export interface QuizPublisher {
  /** Image, then the long question text if any, then the poll: each one replying to the previous. Resolves to the poll's id. */
  post: (chat: ChatTarget, question: QuizQuestion) => Promise<number>;
  /** The answer behind a spoiler, replying to the poll, `buttons` under it. The poll stays open: whoever reads the chat later can still vote. */
  answer: (chat: ChatTarget, question: QuizQuestion, quizMessageId: number, buttons?: Buttons) => Promise<void>;
  /** The question and its answer right away (used by /quiz_preview and /quiz). */
  preview: (chat: ChatTarget, question: QuizQuestion, buttons?: Buttons) => Promise<void>;
}

const sourceOf = (question: QuizQuestion): QuizBatch['source'] => {
  const batch = findQuizBatch(question.id)
  if (!batch) throw new Error(`Question ${question.id} has no batch`)
  return batch.source
}

/** Sends quiz questions and answers where it is told: what to send and when is the service's call. */
export const quizPublisher = (messenger: Messenger): QuizPublisher => {
  const post: QuizPublisher['post'] = async (chat, question) => {
    const { intro, poll, options, correctOptionId } = buildQuizPost(question)
    const to = messenger(chat)

    let replyTo = question.image ? await to.photo(question.image) : undefined
    if (intro) replyTo = await to.plain(intro, { replyTo })
    return await to.poll(poll, options, { correctOptionId, replyTo })
  }

  const answer: QuizPublisher['answer'] = async (chat, question, quizMessageId, buttons) => {
    const html = buildAnswer(question, sourceOf(question))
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
    preview: async (chat, question, buttons) => { await answer(chat, question, await post(chat, question), buttons) }
  }
}
