import { ORPCError, implement } from '@orpc/server'
import { type Authentication } from '#panel/application/access'
import { type Permission, can, permissionsOf } from '#panel/application/permissions'
import { type PanelUser } from '#panel/domain/access'
import { type AuditLog, type SettingsStore } from '#panel/ports'
import { type updateSettings } from '#panel/application/settings'
import { type TrainingStatus, type TrainingStatusReader, type trainingState, type trainingsAhead } from '#training/application/status'
import { type OverrideResult, type TrainingOverrides } from '#training/application/overrides'
import { type attendanceYear } from '#training/application/attendanceHistory'
import { type QuizCatalog } from '#quiz/application/catalog'
import { type QuizEdits } from '#quiz/application/edits'
import { type Editor } from '#quiz/domain/edits'
import { type Training } from '#training/domain/calendar'
import { type RulesQuizService } from '#quiz/application/service'
import { type NextTraining } from '#quiz/ports'
import type { BotConfig, Settings, TeamSettings } from '#config/env'
import { type ChatTarget, messageUrl } from '#shared/chat'
import { atTime } from '#shared/time'
import { contract } from './contract'

// The /health probes' shape, declared here: adapters never import each other
interface Check { status: 'ok' | 'disabled' | 'down'; error?: string }

// The trainings page's reach
const WEEKS_AHEAD = 8

// Quiz photos live under assets/; the bot serves that folder at the root
const assetUrl = (path: string | null) => path && `/${path.replace(/^assets\//, '')}`

export interface ApiDeps {
  config: Pick<BotConfig, 'telegram'>;
  settings: Settings;
  status: TrainingStatusReader;
  stateOf: ReturnType<typeof trainingState>;
  trainingsAhead: ReturnType<typeof trainingsAhead>;
  overrides: Pick<TrainingOverrides, 'cancel' | 'move' | 'undo'>;
  audit: AuditLog;
  settingsStore: Pick<SettingsStore, 'current'>;
  updateSettings: ReturnType<typeof updateSettings>;
  attendanceYear: ReturnType<typeof attendanceYear>;
  quizCatalog: QuizCatalog;
  quizEdits: QuizEdits;
  rulesQuiz: Pick<RulesQuizService, 'answerDue'>;
  nextTraining: NextTraining;
  /** Whether the team chat's history can be read: the live count needs it. */
  historyReadable: () => boolean;
  dependencies: () => Promise<Record<string, Check>>;
  startedAt: Date;
  version: string;
}

const announcementOf = ({ training, nextAnnouncement, announcementId, count }: TrainingStatus, chat: ChatTarget) => {
  if (announcementId !== undefined) return { state: 'posted' as const, link: messageUrl(chat, announcementId) }
  if (nextAnnouncement.training.scheduledAt.getTime() === training.scheduledAt.getTime()) return { state: 'due' as const, at: nextAnnouncement.announcesAt }
  return { state: count === 'unreadable' ? 'unreadable' as const : 'missing' as const }
}

/** The procedures for a live session of someone who has `permission`. */
const apiFor = (permission: Permission) => implement(contract)
  .$context<{ authentication: Authentication }>()
  .use(({ context: { authentication }, next }) => {
    if ('refused' in authentication) throw new ORPCError(authentication.refused === 'unauthenticated' ? 'UNAUTHORIZED' : 'FORBIDDEN')
    if (!can(authentication.user, permission)) throw new ORPCError('FORBIDDEN')
    return next({ context: { user: authentication.user } })
  })

const panelApi = apiFor('usePanel')
const trainingsApi = apiFor('manageTrainings')
const trainingSettingsApi = apiFor('editTrainingSettings')
const quizReviewApi = apiFor('reviewQuizChanges')
const botSettingsApi = apiFor('editBotSettings')

const trainingHalf = ({ attendance, seasons }: TeamSettings) => ({ attendance, seasons })
const botHalf = ({ enableTrainerMessages, llmEnabled, rulesQuiz }: TeamSettings) => ({ enableTrainerMessages, llmEnabled, rulesQuiz })

/** The procedures: each calls use cases, nothing else (DOT-014). */
export const apiRouter = (deps: ApiDeps) => {
  const { config, settings, status, stateOf, overrides, audit, settingsStore, rulesQuiz, nextTraining, historyReadable, dependencies, startedAt, version } = deps

  const editor = (user: PanelUser): Editor => ({ telegramId: user.telegramId, name: user.name, reviewer: can(user, 'reviewQuizChanges') })
  const refuse = (why: string) => new ORPCError('BAD_REQUEST', { message: `Nothing changed: ${why}` })

  const shown = (training: Training) => ({
    scheduledAt: training.scheduledAt, startsAt: training.startsAt, location: training.location, season: training.season, state: stateOf(training)
  })

  const saved = async (half: Parameters<ApiDeps['updateSettings']>[0], user: PanelUser): Promise<TeamSettings> => {
    const result = await deps.updateSettings(half, user, new Date())
    if ('refused' in result) throw refuse(result.refused)
    return result.settings
  }

  /** A refusal is a 400 naming it; a change is audited, then shown. */
  const changed = async (action: string, user: PanelUser, result: OverrideResult, now: Date) => {
    if ('refused' in result) throw refuse(result.refused)
    await audit({ at: now, user, action, before: shown(result.before), after: shown(result.training) })
    return { training: shown(result.training), teamTold: result.teamTold }
  }

  return panelApi.router({
    me: panelApi.me.handler(({ context: { user } }) => ({ ...user, permissions: permissionsOf(user) })),

    overview: panelApi.overview.handler(async ({ context: { user } }) => {
      const current = await status(historyReadable(), new Date())
      const { training, count, checks } = current
      return {
        training: shown(training),
        announcement: announcementOf(current, config.telegram.teamChat),
        count: typeof count === 'object' ? { count: count.count, threshold: count.threshold } : null,
        checks,
        quiz: { enabled: settings().rulesQuiz.enabled, mode: nextTraining.mode(), answerDue: rulesQuiz.answerDue() ?? null },
        bot: can(user, 'seeBotHealth') ? { health: await dependencies(), version, startedAt } : null
      }
    }),

    trainings: trainingsApi.trainings.handler(async () => {
      const now = new Date()
      const next = await status(historyReadable(), now)
      return deps.trainingsAhead(now, WEEKS_AHEAD).map(training => {
        const isNext = training.scheduledAt.getTime() === next.training.scheduledAt.getTime()
        const announced = isNext && next.announcementId !== undefined
          ? { link: messageUrl(config.telegram.teamChat, next.announcementId), count: typeof next.count === 'object' ? next.count.count : undefined, threshold: training.minAttendance }
          : null
        return { ...shown(training), announced }
      })
    }),

    cancelTraining: trainingsApi.cancelTraining.handler(async ({ input: { scheduledAt }, context: { user } }) => {
      const now = new Date()
      return await changed('cancelTraining', user, await overrides.cancel(scheduledAt, now), now)
    }),

    moveTraining: trainingsApi.moveTraining.handler(async ({ input: { scheduledAt, time, location }, context: { user } }) => {
      const now = new Date()
      const [hour, minute] = time?.split(':').map(Number) ?? []
      const startsAt = time === undefined ? undefined : atTime(scheduledAt, { hour, minute })
      return await changed('moveTraining', user, await overrides.move(scheduledAt, { startsAt, location }, now), now)
    }),

    undoOverride: trainingsApi.undoOverride.handler(async ({ input: { scheduledAt }, context: { user } }) => {
      const now = new Date()
      return await changed('undoOverride', user, await overrides.undo(scheduledAt, now), now)
    }),

    attendance: panelApi.attendance.handler(async ({ input: { year } }) => await deps.attendanceYear(year)),

    quizQuestions: panelApi.quizQuestions.handler(async () => await deps.quizCatalog.list()),

    quizQuestion: panelApi.quizQuestion.handler(async ({ input: { id } }) => {
      const question = await deps.quizCatalog.question(id)
      if (!question) throw new ORPCError('NOT_FOUND', { message: `No question ${id}` })
      return { ...question, image: assetUrl(question.image), answerImage: assetUrl(question.answerImage) }
    }),

    quizDraft: panelApi.quizDraft.handler(async ({ input: { id } }) => {
      const stored = await deps.quizEdits.stored(id)
      if (!stored) throw new ORPCError('NOT_FOUND', { message: `No question ${id}` })
      return stored
    }),

    submitQuizChange: panelApi.submitQuizChange.handler(async ({ input, context: { user } }) => {
      const result = await deps.quizEdits.submit(input, editor(user), new Date())
      if ('refused' in result) throw refuse(result.refused)
      return result
    }),

    quizRequests: panelApi.quizRequests.handler(async ({ context: { user } }) => (await deps.quizEdits.requests(editor(user))).map(({ id, change, question, effect, requester, status, reason, createdAt, reviewedAt }) => ({
      id, kind: change.kind, questionId: 'question' in change ? change.question.id : change.id, question, answer: 'question' in change ? change.question.answer : null, effect: effect ?? null,
      requester: requester.name, status, reason: reason ?? null, createdAt, reviewedAt: reviewedAt ?? null
    }))),

    reviewQuizRequest: quizReviewApi.reviewQuizRequest.handler(async ({ input, context: { user } }) => {
      const now = new Date()
      const result = input.decision === 'approve' ? await deps.quizEdits.approve(input.id, editor(user), now) : await deps.quizEdits.reject(input.id, editor(user), input.reason, now)
      if ('refused' in result) throw refuse(result.refused)
      return { status: 'approved' in result ? 'approved' as const : 'rejected' as const }
    }),

    trainingSettings: trainingSettingsApi.trainingSettings.handler(() => trainingHalf(settingsStore.current())),

    updateTrainingSettings: trainingSettingsApi.updateTrainingSettings.handler(async ({ input, context: { user } }) => trainingHalf(await saved(input, user))),

    botSettings: botSettingsApi.botSettings.handler(() => botHalf(settingsStore.current())),

    updateBotSettings: botSettingsApi.updateBotSettings.handler(async ({ input, context: { user } }) => botHalf(await saved(input, user)))
  })
}
