import { z } from 'zod'
import { type BankQuestion } from '#quiz/domain/question'
import { type QuizBank } from '#quiz/ports'
import { type Database } from './database'
import { type Prisma, type QuizQuestion as Row } from './generated/client'

// Checked on the way out: a question edited by hand in the database must not reach the quiz malformed
const difficulty = z.enum(['easy', 'medium', 'hard'])
const modes = z.array(z.enum(['outdoor', 'indoor'])).min(1)
const wrong = z.array(z.string()).min(1)

const toQuestion = (row: Row): BankQuestion => ({
  id: row.id,
  difficulty: difficulty.parse(row.difficulty),
  modes: modes.parse(row.modes),
  ...(row.ref !== null && { ref: row.ref }),
  question: row.question,
  answer: row.answer,
  wrong: wrong.parse(row.wrong),
  ...(row.explanation !== null && { explanation: row.explanation }),
  ...(row.image !== null && { image: row.image }),
  ...(row.answerImage !== null && { answerImage: row.answerImage }),
  source: { title: row.sourceTitle, url: row.sourceUrl },
  signal: row.signal,
  ...(row.skip && { skip: true })
})

const toRow = (question: BankQuestion): Prisma.QuizQuestionCreateInput => ({
  id: question.id,
  difficulty: question.difficulty,
  modes: question.modes,
  ref: question.ref ?? null,
  question: question.question,
  answer: question.answer,
  wrong: question.wrong,
  explanation: question.explanation ?? null,
  image: question.image ?? null,
  answerImage: question.answerImage ?? null,
  sourceTitle: question.source.title,
  sourceUrl: question.source.url,
  signal: question.signal,
  skip: question.skip ?? false
})

/** The question bank, read from the database: its source of truth. */
export const quizBank = (database: Database): QuizBank => ({
  asked: async () => (await database.quizQuestion.findMany({ where: { skip: false }, orderBy: { id: 'asc' } })).map(toQuestion),
  find: async id => {
    const row = await database.quizQuestion.findUnique({ where: { id } })
    return row ? toQuestion(row) : undefined
  }
})

/**
 * Inserts `questions` when the bank is empty, else nothing: questions are edited in the database
 * once it holds them. All or none, so a failed seed is retried whole. Resolves to how many it inserted.
 */
export const seedQuizQuestions = async (database: Database, questions: BankQuestion[]): Promise<number> =>
  await database.$transaction(async transaction => {
    if (await transaction.quizQuestion.count() > 0) return 0
    return (await transaction.quizQuestion.createMany({ data: questions.map(toRow) })).count
  })

/** Writes every one of `questions` over its row, or inserts it; rows of other ids stay. Resolves to how many it wrote. */
export const syncQuizQuestions = async (database: Database, questions: BankQuestion[]): Promise<number> => {
  const rows = questions.map(toRow)
  await database.$transaction(rows.map(row => database.quizQuestion.upsert({ where: { id: row.id }, create: row, update: row })))
  return rows.length
}
