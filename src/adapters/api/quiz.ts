import { ORPCError } from '@orpc/server'
import { can } from '#panel/application/permissions'
import { type PanelUser } from '#panel/domain/access'
import { type QuizCatalog } from '#quiz/application/catalog'
import { type QuizEdits } from '#quiz/application/edits'
import { type flagRemoval } from '#quiz/application/flag'
import { type Editor } from '#quiz/domain/edits'
import { assetUrl } from '#shared/assets'
import { apiFor, readApiFor, unlessRefused } from './procedures'

const panelApi = readApiFor('usePanel')
const submitApi = apiFor('usePanel')
const reviewApi = apiFor('reviewQuizChanges')

export interface QuizDeps {
  quizCatalog: QuizCatalog;
  quizEdits: QuizEdits;
  removeFlag: ReturnType<typeof flagRemoval>;
}

const editor = (user: PanelUser): Editor => ({ telegramId: user.telegramId, name: user.name, reviewer: can(user, 'reviewQuizChanges') })
const noQuestion = (id: string) => new ORPCError('NOT_FOUND', { message: `No question ${id}` })

export const quizProcedures = ({ quizCatalog, quizEdits, removeFlag }: QuizDeps) => ({
  quizQuestions: panelApi.quizQuestions.handler(async () => await quizCatalog.list()),

  quizProgress: panelApi.quizProgress.handler(async () => await quizCatalog.progress()),

  quizQuestion: panelApi.quizQuestion.handler(async ({ input: { id }, context: { user } }) => {
    const question = await quizCatalog.question(id, user.telegramId)
    if (!question) throw noQuestion(id)
    return { ...question, image: question.image && assetUrl(question.image), answerImage: question.answerImage && assetUrl(question.answerImage) }
  }),

  quizDraft: panelApi.quizDraft.handler(async ({ input: { id } }) => {
    const stored = await quizEdits.stored(id)
    if (!stored) throw noQuestion(id)
    return stored
  }),

  submitQuizChange: submitApi.submitQuizChange.handler(async ({ input, context: { user } }) => unlessRefused(await quizEdits.submit(input, editor(user), new Date()))),

  removeMyQuizFlag: submitApi.removeMyQuizFlag.handler(async ({ input: { id }, context: { user } }) => unlessRefused(await removeFlag(id, user.telegramId))),

  quizRequests: panelApi.quizRequests.handler(async ({ context: { user } }) => (await quizEdits.requests(editor(user))).map(({ id, change, questionId, question, effect, requester, status, reason, createdAt, reviewedAt }) => ({
    id, kind: change.kind, questionId, question, answer: 'question' in change ? change.question.answer : null, effect: effect ?? null,
    requester: requester.name, status, reason: reason ?? null, createdAt, reviewedAt: reviewedAt ?? null
  }))),

  reviewQuizRequest: reviewApi.reviewQuizRequest.handler(async ({ input, context: { user } }) => {
    const now = new Date()
    const result = unlessRefused(input.decision === 'approve' ? await quizEdits.approve(input.id, editor(user), now) : await quizEdits.reject(input.id, editor(user), input.reason, now))
    return { status: 'approved' in result ? 'approved' as const : 'rejected' as const }
  })
})
