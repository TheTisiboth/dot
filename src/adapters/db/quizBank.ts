import { z } from 'zod'
import { type BankQuestion } from '#quiz/domain/question'
import { type QuizChange, type QuizChangeRequest, type StoredQuestion, changedId } from '#quiz/domain/edits'
import { type Applied, type QuizBank, type QuizChangeStore } from '#quiz/ports'
import { type Database } from './database'
import { type Prisma, type QuizChangeRequest as RequestRow, type QuizQuestion as Row } from './generated/client'

// Checked on the way out: a question edited by hand in the database must not reach the quiz malformed
const modes = z.array(z.enum(['outdoor', 'indoor'])).min(1)
const wrong = z.array(z.string()).min(1)

const toQuestion = (row: Row): BankQuestion => ({
  id: row.id,
  difficulty: row.difficulty,
  modes: modes.parse(row.modes),
  ...(row.ref !== null && { ref: row.ref }),
  question: row.question,
  answer: row.answer,
  wrong: wrong.parse(row.wrong),
  ...(row.explanation !== null && { explanation: row.explanation }),
  ...(row.image !== null && { image: row.image }),
  ...(row.answerImage !== null && { answerImage: row.answerImage }),
  source: { title: row.sourceTitle, url: row.sourceUrl },
  signal: row.signal
})

const toStored = (row: Row): StoredQuestion => ({ ...toQuestion(row), archived: row.archived, version: row.version })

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
  signal: question.signal
})

/** The question bank, read from the database: its source of truth. */
export const quizBank = (database: Database): QuizBank => ({
  all: async () => (await database.quizQuestion.findMany({ where: { archived: false }, orderBy: { id: 'asc' } })).map(toQuestion),
  stored: async () => (await database.quizQuestion.findMany({ orderBy: { id: 'asc' } })).map(toStored),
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

// Why an approval did not apply: the request is then rejected with it
const NOT_APPLIED: Record<'stale' | 'taken' | 'missing', string> = {
  stale: 'The question changed since this request',
  taken: 'Another question took this id since this request',
  missing: 'The question is no longer in the bank'
}

/** The change a request row holds: its payload was validated when the request was made (DOT-004). */
const toChange = ({ kind, questionId, payload, baseVersion }: RequestRow): QuizChange => {
  // The library boundary: Prisma types JSON columns loosely
  const question = payload as unknown as BankQuestion
  if (kind === 'create') return { kind, question }
  return kind === 'update' ? { kind, question, baseVersion: baseVersion ?? 0 } : { kind, id: questionId, baseVersion: baseVersion ?? 0 }
}

const questionText = async (database: Pick<Database, 'quizQuestion'>, change: QuizChange): Promise<string> => {
  if ('question' in change) return change.question.question
  return (await database.quizQuestion.findUnique({ where: { id: change.id }, select: { question: true } }))?.question ?? change.id
}

const toRequest = async (database: Pick<Database, 'quizQuestion'>, row: RequestRow): Promise<QuizChangeRequest> => {
  const change = toChange(row)
  return {
    id: row.id,
    change,
    question: await questionText(database, change),
    requester: { telegramId: row.requesterId, name: row.requesterName },
    status: row.status,
    ...(row.reason !== null && { reason: row.reason }),
    createdAt: row.createdAt,
    ...(row.reviewedAt !== null && { reviewedAt: row.reviewedAt })
  }
}

const applyIn = async (tx: Prisma.TransactionClient, change: QuizChange): Promise<Applied> => {
  const row = await tx.quizQuestion.findUnique({ where: { id: changedId(change) } })
  if (change.kind === 'create') {
    if (row) return { refused: 'taken' }
    await tx.quizQuestion.create({ data: toRow(change.question) })
    return { before: undefined }
  }
  if (!row) return { refused: 'missing' }
  if (row.version !== change.baseVersion) return { refused: 'stale' }
  const fields = 'question' in change ? toRow(change.question) : { archived: change.kind === 'archive' }
  await tx.quizQuestion.update({ where: { id: row.id }, data: { ...fields, version: row.version + 1 } })
  return { before: toStored(row) }
}

/** The panel's writes to the bank, and the change requests waiting for a reviewer. */
export const quizChanges = (database: Database): QuizChangeStore => ({
  stored: async id => {
    const row = await database.quizQuestion.findUnique({ where: { id } })
    return row ? toStored(row) : undefined
  },

  apply: async change => await database.$transaction(async tx => await applyIn(tx, change)),

  request: async (change, { telegramId, name }, at) => await toRequest(database, await database.quizChangeRequest.create({
    data: {
      kind: change.kind,
      questionId: changedId(change),
      ...('question' in change && { payload: change.question as unknown as Prisma.InputJsonObject }),
      baseVersion: change.kind === 'create' ? null : change.baseVersion,
      requesterId: telegramId,
      requesterName: name,
      createdAt: at
    }
  })),

  requests: async () => await Promise.all((await database.quizChangeRequest.findMany({ orderBy: { id: 'desc' } })).map(async row => await toRequest(database, row))),

  approve: async (id, reviewer, at) => await database.$transaction(async tx => {
    const row = await tx.quizChangeRequest.findUnique({ where: { id } })
    if (row?.status !== 'pending') return { refused: 'closed' as const }
    const request = await toRequest(tx, row)
    const applied = await applyIn(tx, request.change)
    await tx.quizChangeRequest.update({
      where: { id },
      data: { status: 'refused' in applied ? 'rejected' : 'approved', reviewerId: reviewer.telegramId, reviewedAt: at, ...('refused' in applied && applied.refused !== 'closed' && { reason: NOT_APPLIED[applied.refused] }) }
    })
    return { ...applied, request }
  }),

  reject: async (id, reviewer, reason, at) => {
    const { count } = await database.quizChangeRequest.updateMany({ where: { id, status: 'pending' }, data: { status: 'rejected', reviewerId: reviewer.telegramId, reason, reviewedAt: at } })
    return count === 1
  }
})
