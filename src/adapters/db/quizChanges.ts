import { type BankQuestion } from '#quiz/domain/question'
import { type QuizChange, type QuizChangeRequest, changedId, effectOf } from '#quiz/domain/edits'
import { type Applied, type QuizChangeStore } from '#quiz/ports'
import { type Database } from '#adapters/db/database'
import { type Prisma, type QuizChangeRequest as RequestRow, type QuizQuestion as Row } from '#adapters/db/generated/client'
import { toRow, toStored } from '#adapters/db/quizBank'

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

/** `stored` is the question it changes as it is now, if the bank has it. */
const toRequest = (row: RequestRow, stored: Row | null): QuizChangeRequest => {
  const change = toChange(row)
  return {
    id: row.id,
    change,
    questionId: row.questionId,
    question: 'question' in change ? change.question.question : stored?.question ?? row.questionId,
    ...(row.status === 'pending' && { effect: effectOf(change, stored ? toStored(stored) : undefined) }),
    requester: { telegramId: row.requesterId, name: row.requesterName },
    status: row.status,
    ...(row.reason !== null && { reason: row.reason }),
    createdAt: row.createdAt,
    ...(row.reviewedAt !== null && { reviewedAt: row.reviewedAt })
  }
}

const readRequest = async (database: Pick<Database, 'quizQuestion'>, row: RequestRow) =>
  toRequest(row, await database.quizQuestion.findUnique({ where: { id: row.questionId } }))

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
  // They were about the question before this change
  await tx.quizFlag.deleteMany({ where: { questionId: row.id } })
  return { before: toStored(row) }
}

/** The panel's writes to the bank, and the change requests waiting for a reviewer. */
export const quizChanges = (database: Database): QuizChangeStore => ({
  stored: async id => {
    const row = await database.quizQuestion.findUnique({ where: { id } })
    return row ? toStored(row) : undefined
  },

  apply: async change => await database.$transaction(async tx => await applyIn(tx, change)),

  request: async (change, { telegramId, name }, at) => await readRequest(database, await database.quizChangeRequest.create({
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

  requests: async () => await Promise.all((await database.quizChangeRequest.findMany({ orderBy: { id: 'desc' } })).map(async row => await readRequest(database, row))),

  approve: async (id, reviewer, at) => await database.$transaction(async tx => {
    const row = await tx.quizChangeRequest.findUnique({ where: { id } })
    if (row?.status !== 'pending') return { refused: 'closed' as const }
    const request = await readRequest(tx, row)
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
