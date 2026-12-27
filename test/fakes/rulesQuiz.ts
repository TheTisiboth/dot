import { QUIZ_QUESTIONS, findQuizQuestion } from '#quiz/data'
import { type RulesQuizService } from '#quiz/application/service'
import { type QuizPublisher } from '#quiz/application/publisher'
import { type BankQuestion } from '#quiz/domain/question'
import { type QuizFlag } from '#quiz/domain/flag'
import { type QuizBank, type QuizFlagStore, type QuizStore } from '#quiz/ports'

interface QuizTarget { chatId: string; threadId?: number }

/** Records which quiz actions ran, in order. */
export const makeFakeRulesQuiz = () => {
  const question = QUIZ_QUESTIONS[0]

  const fake = {
    calls: [] as string[],
    /** The missed run each catch-up named, undefined for a run on time. */
    sinces: [] as Array<Date | undefined>,
    sendScheduled: async (_now: Date, since?: Date) => { fake.calls.push('sendScheduled'); fake.sinces.push(since); return { status: 'sent' } as const },
    armAnswer: async () => { fake.calls.push('armAnswer') },
    answerDue: () => undefined,
    find: async (id: string) => findQuizQuestion(id),
    pickNext: async () => { fake.calls.push('pickNext'); return question },
    postNext: async () => { fake.calls.push('postNext'); return question },
    answerLatest: async () => { fake.calls.push('answerLatest'); return question }
  }

  // RulesQuizService has private fields, so no object literal satisfies it structurally
  return fake as unknown as typeof fake & RulesQuizService
}

/** Records where previews went; posts and answers are the service's, faked above. */
export const makeFakeQuizPublisher = () => {
  const previews: Array<{ target: QuizTarget; question: BankQuestion }> = []
  const publisher: QuizPublisher = {
    post: async () => ({ messageId: 0, pollId: 'p0' }),
    answer: async () => undefined,
    preview: async (target, question) => { previews.push({ target, question }) }
  }
  return { ...publisher, previews }
}

/** The bank from the fixture, as the seed leaves the database: its second implementation. */
export const makeFakeQuizBank = (questions: BankQuestion[] = QUIZ_QUESTIONS): QuizBank => ({
  all: async () => questions,
  stored: async () => questions.map(question => ({ ...question, archived: false, version: 1 })),
  find: async id => questions.find(question => question.id === id)
})

/** One flag per person and question, like the table. */
export const makeFakeQuizFlags = (): QuizFlagStore => {
  const rows = new Map<string, QuizFlag>()
  return {
    record: async (flag, telegramId) => { rows.set(`${flag.questionId} ${telegramId}`, flag) },
    remove: async (questionId, telegramId) => rows.delete(`${questionId} ${telegramId}`),
    flags: async () => [...rows.values()].sort((a, b) => b.flaggedAt.getTime() - a.flaggedAt.getTime()),
    ofQuestion: async (questionId, viewerId) => [...rows].filter(([, flag]) => flag.questionId === questionId)
      .map(([key, flag]) => ({ ...flag, mine: key === `${questionId} ${viewerId}` })).sort((a, b) => b.flaggedAt.getTime() - a.flaggedAt.getTime())
  }
}

/** Records what the quiz writes to the database, in order. */
export const makeFakeQuizStore = () => {
  const writes: string[] = []
  const store: Pick<QuizStore, 'recordPost' | 'recordAnswer'> = {
    recordPost: async (_chat, { messageId, questionId, pollId }) => { writes.push(`post ${messageId} ${questionId} ${pollId}`) },
    recordAnswer: async (_chat, quizMessageId, answeredAt) => { writes.push(`answer ${quizMessageId} ${answeredAt.toISOString()}`) }
  }
  return { ...store, writes }
}
