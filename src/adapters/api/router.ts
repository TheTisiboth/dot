import { can, permissionsOf } from '#panel/application/permissions'
import { type RulesQuizService } from '#quiz/application/service'
import { type AnnouncementStatus } from '#training/application/status'
import { type ChatTarget, messageUrl } from '#shared/chat'
import { readApiFor } from './procedures'
import { type QuizDeps, quizProcedures } from './quiz'
import { type SettingsDeps, settingsProcedures } from './settings'
import { type TacticDeps, tacticProcedures } from './tactics'
import { type TournamentDeps, tournamentProcedures } from './tournaments'
import { type TrainingDeps, shownTraining, trainingProcedures } from './trainings'

// The /health probes' shape, declared here: adapters never import each other
interface Check { status: 'ok' | 'disabled' | 'down'; error?: string }

export interface ApiDeps extends TrainingDeps, QuizDeps, SettingsDeps, TournamentDeps, TacticDeps {
  rulesQuiz: Pick<RulesQuizService, 'answerDue'>;
  dependencies: () => Promise<Record<string, Check>>;
  startedAt: Date;
  version: string;
}

const panelApi = readApiFor('usePanel')

const shownAnnouncement = (announcement: AnnouncementStatus, chat: ChatTarget) =>
  announcement.state === 'posted' ? { state: announcement.state, link: messageUrl(chat, announcement.id) } : announcement

/** The procedures: each calls use cases, nothing else (DOT-014). One left out does not compile. */
export const apiRouter = (deps: ApiDeps) => {
  const { config, settings, status, stateOf, rulesQuiz, quizCatalog, dependencies, startedAt, version } = deps

  return panelApi.router({
    me: panelApi.me.handler(({ context: { user } }) => ({ ...user, permissions: permissionsOf(user) })),

    overview: panelApi.overview.handler(async ({ context: { user } }) => {
      const { training, announcement, count, checks } = await status(new Date())
      const { enabled, mode } = settings().rulesQuiz
      return {
        training: shownTraining(training, stateOf),
        announcement: shownAnnouncement(announcement, config.telegram.teamChat),
        count: typeof count === 'object' && !training.cancelled ? { count: count.count, threshold: count.threshold } : null,
        checks,
        quiz: { enabled, mode, answerDue: rulesQuiz.answerDue() ?? null, latest: await quizCatalog.latest() ?? null },
        bot: can(user, 'seeBotHealth') ? { health: await dependencies(), version, startedAt } : null
      }
    }),

    ...trainingProcedures(deps),
    ...quizProcedures(deps),
    ...settingsProcedures(deps),
    ...tournamentProcedures(deps),
    ...tacticProcedures(deps)
  })
}
