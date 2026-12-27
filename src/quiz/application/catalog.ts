import { type ChatTarget } from '#shared/chat'
import { buildAnswer } from '#quiz/domain/answer'
import { buildQuizPost, questionCard } from '#quiz/domain/post'
import { quizProgress } from '#quiz/domain/progress'
import { type QuizBank, type QuizFlagStore, type QuizStore } from '#quiz/ports'

interface CatalogDeps {
  bank: Pick<QuizBank, 'stored' | 'find'>;
  store: Pick<QuizStore, 'posts'>;
  flags: Pick<QuizFlagStore, 'flags' | 'ofQuestion'>;
  /** The rules chat: without one, nothing was asked. */
  chat: ChatTarget | undefined;
}

// Options in the bank's order, the answer first: the poll shuffles them when it is posted
const UNSHUFFLED = () => 0

/** The bank as the panel lists it, archived questions too: each question with how often and when it was last asked, and how many people flagged it. */
export const quizCatalog = ({ bank, store, flags, chat }: CatalogDeps) => {
  const posts = async () => chat ? await store.posts(chat) : []

  return {
    async list() {
      const [questions, asked, flagged] = await Promise.all([bank.stored(), posts(), flags.flags()])
      return {
        questions: questions.map(({ id, difficulty, modes, signal, ref, question, archived, version }) => {
          const ofQuestion = asked.filter(post => post.questionId === id)
          return { id, difficulty, modes, signal, ref: ref ?? null, question, archived, version, asked: ofQuestion.length, lastAskedAt: ofQuestion[0]?.postedAt ?? null, flags: flagged.filter(({ questionId }) => questionId === id).length }
        })
      }
    },

    /** The newest poll in the rules chat, with its question's text while the bank has it, and its votes once it got some. */
    async latest() {
      const [newest] = await posts()
      if (!newest) return undefined
      const question = await bank.find(newest.questionId)
      return { questionId: newest.questionId, question: question?.question ?? null, askedAt: newest.postedAt, answered: newest.answeredAt !== undefined, votes: newest.votes ?? null }
    },

    /** How well the team answers, over every poll that got a vote. */
    async progress() {
      const [asked, questions] = await Promise.all([posts(), bank.stored()])
      const voted = asked.flatMap(({ questionId, postedAt, votes }) => votes && votes.voters > 0 ? [{ questionId, askedAt: postedAt, ...votes }] : [])
      return quizProgress(voted, questions)
    },

    /** What a link to its page shows; undefined if the bank has no such id. */
    async card(id: string) {
      const question = await bank.find(id)
      return question && questionCard(question)
    },

    /** One question as the bot posts it, the poll and its answer, with when it was asked and its flags, `viewerId`'s own marked; undefined if the bank has no such id. */
    async question(id: string, viewerId: string) {
      const question = await bank.find(id)
      if (!question) return undefined
      const { intro, poll, options, correctOptionId } = buildQuizPost(question, UNSHUFFLED)
      return {
        id, difficulty: question.difficulty, modes: question.modes, signal: question.signal,
        intro: intro ?? null, poll, options, correctOptionId,
        answerHtml: buildAnswer(question, question.source),
        image: question.image ?? null, answerImage: question.answerImage ?? null,
        askedAt: (await posts()).filter(post => post.questionId === id).map(({ postedAt }) => postedAt),
        flags: (await flags.ofQuestion(id, viewerId)).map(({ reason, flaggedAt, mine }) => ({ reason, flaggedAt, mine }))
      }
    }
  }
}

export type QuizCatalog = ReturnType<typeof quizCatalog>
