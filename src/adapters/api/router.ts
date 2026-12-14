import { can, permissionsOf } from '#panel/application/permissions'
import { type RulesQuizService } from '#quiz/application/service'
import { type NextTraining } from '#quiz/ports'
import { type AnnouncementStatus } from '#training/application/status'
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

const shownAnnouncement = (announcement: AnnouncementStatus, chat: ChatTarget, linked: boolean) =>
  announcement.state === 'posted' ? { state: announcement.state, link: linked ? messageUrl(chat, announcement.id) : undefined } : announcement

/** The procedures: each calls use cases, nothing else (DOT-014). One left out does not compile. */
export const apiRouter = (deps: ApiDeps) => {
  const { config, settings, status, stateOf, rulesQuiz, nextTraining, historyReadable, dependencies, startedAt, version } = deps

  return panelApi.router({
    me: panelApi.me.handler(({ context: { user } }) => ({ ...user, permissions: permissionsOf(user) })),

    overview: panelApi.overview.handler(async ({ context: { user } }) => {
      const { training, announcement, count, checks } = await status(historyReadable(), new Date())
      return {
        training: shownTraining(training, stateOf),
        announcement: shownAnnouncement(announcement, config.telegram.teamChat, can(user, 'seeTeam')),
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
