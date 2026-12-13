import { can, permissionsOf } from '#panel/application/permissions'
import { type RulesQuizService } from '#quiz/application/service'
import { type NextTraining } from '#quiz/ports'
import { type TrainingStatus } from '#training/application/status'
import type { Settings } from '#config/env'
import { type ChatTarget, messageUrl } from '#shared/chat'
import { apiFor } from './procedures'
import { type QuizDeps, quizProcedures } from './quiz'
import { type SettingsDeps, settingsProcedures } from './settings'
import { type TrainingDeps, shownTraining, trainingProcedures } from './trainings'

// The /health probes' shape, declared here: adapters never import each other
interface Check { status: 'ok' | 'disabled' | 'down'; error?: string }

export interface ApiDeps extends TrainingDeps, QuizDeps, SettingsDeps {
  settings: Settings;
  rulesQuiz: Pick<RulesQuizService, 'answerDue'>;
  nextTraining: NextTraining;
  dependencies: () => Promise<Record<string, Check>>;
  startedAt: Date;
  version: string;
}

const panelApi = apiFor('usePanel')

const announcementOf = ({ training, nextAnnouncement, announcementId, count }: TrainingStatus, chat: ChatTarget) => {
  if (announcementId !== undefined) return { state: 'posted' as const, link: messageUrl(chat, announcementId) }
  if (nextAnnouncement.training.scheduledAt.getTime() === training.scheduledAt.getTime()) return { state: 'due' as const, at: nextAnnouncement.announcesAt }
  return { state: count === 'unreadable' ? 'unreadable' as const : 'missing' as const }
}

/** The procedures: each calls use cases, nothing else (DOT-014). One left out does not compile. */
export const apiRouter = (deps: ApiDeps) => {
  const { config, settings, status, stateOf, rulesQuiz, nextTraining, historyReadable, dependencies, startedAt, version } = deps

  return panelApi.router({
    me: panelApi.me.handler(({ context: { user } }) => ({ ...user, permissions: permissionsOf(user) })),

    overview: panelApi.overview.handler(async ({ context: { user } }) => {
      const current = await status(historyReadable(), new Date())
      const { training, count, checks } = current
      return {
        training: shownTraining(training, stateOf),
        announcement: announcementOf(current, config.telegram.teamChat),
        count: typeof count === 'object' ? { count: count.count, threshold: count.threshold } : null,
        checks,
        quiz: { enabled: settings().rulesQuiz.enabled, mode: nextTraining.mode(), answerDue: rulesQuiz.answerDue() ?? null },
        bot: can(user, 'seeBotHealth') ? { health: await dependencies(), version, startedAt } : null
      }
    }),

    ...trainingProcedures(deps),
    ...quizProcedures(deps),
    ...settingsProcedures(deps)
  })
}
