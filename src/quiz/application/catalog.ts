import { type ChatTarget } from '#shared/chat'
import { buildAnswer } from '#quiz/domain/answer'
import { roundProgress } from '#quiz/domain/picker'
import { buildQuizPost } from '#quiz/domain/post'
import { ALL_MODES } from '#quiz/data/modes'
import { type QuizBank, type QuizStore } from '#quiz/ports'

interface CatalogDeps {
  bank: Pick<QuizBank, 'stored' | 'find'>;
  store: Pick<QuizStore, 'posts'>;
  /** The rules chat: without one, nothing was asked. */
  chat: ChatTarget | undefined;
}

// Options in the bank's order, the answer first: the poll shuffles them when it is posted
const UNSHUFFLED = () => 0

/** The bank as the panel lists it, archived questions too: each question with how often and when it was last asked, and where each mode's round stands. */
export const quizCatalog = ({ bank, store, chat }: CatalogDeps) => {
  const posts = async () => chat ? await store.posts(chat) : []

  return {
    async list() {
      const [questions, asked] = await Promise.all([bank.stored(), posts()])
      const askedIds = asked.map(({ questionId }) => questionId)
      const inUse = questions.filter(({ archived }) => !archived)
      return {
        questions: questions.map(({ id, difficulty, modes, signal, ref, question, archived, version }) => {
          const ofQuestion = asked.filter(post => post.questionId === id)
          return { id, difficulty, modes, signal, ref: ref ?? null, question, archived, version, asked: ofQuestion.length, lastAskedAt: ofQuestion[0]?.postedAt ?? null }
        }),
        rounds: ALL_MODES.map(mode => roundProgress(inUse, mode, askedIds))
      }
    },

    /** One question as the bot posts it, the poll and its answer, with when it was asked; undefined if the bank has no such id. */
    async question(id: string) {
      const question = await bank.find(id)
      if (!question) return undefined
      const { intro, poll, options, correctOptionId } = buildQuizPost(question, UNSHUFFLED)
      return {
        id, difficulty: question.difficulty, modes: question.modes, signal: question.signal,
        intro: intro ?? null, poll, options, correctOptionId,
        answerHtml: buildAnswer(question, question.source),
        image: question.image ?? null, answerImage: question.answerImage ?? null,
        askedAt: (await posts()).filter(post => post.questionId === id).map(({ postedAt }) => postedAt)
      }
    }
  }
}

export type QuizCatalog = ReturnType<typeof quizCatalog>
