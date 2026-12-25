import { can, permissionsOf, readsOnly } from '#panel/application/permissions'
import { type RulesQuizService } from '#quiz/application/service'
import { type NextTraining } from '#quiz/ports'
import { type AnnouncementStatus } from '#training/application/status'
import { type ChatTarget, messageUrl } from '#shared/chat'
import { readApiFor } from '#adapters/api/procedures'
import { type QuizDeps, quizProcedures } from '#adapters/api/quiz'
import { type SettingsDeps, settingsProcedures } from '#adapters/api/settings'
import { type TacticDeps, tacticProcedures } from '#adapters/api/tactics'
import { type TournamentDeps, tournamentProcedures } from '#adapters/api/tournaments'
import { type TrainingDeps, shownTraining, trainingProcedures } from '#adapters/api/trainings'

// The /health probes' shape, declared here: adapters never import each other
interface Check { status: 'ok' | 'disabled' | 'down'; error?: string }

export interface ApiDeps extends TrainingDeps, QuizDeps, SettingsDeps, TournamentDeps, TacticDeps {
  rulesQuiz: Pick<RulesQuizService, 'answerDue'>;
  nextTraining: NextTraining;
  dependencies: () => Promise<Record<string, Check>>;
  startedAt: Date;
  version: string;
}

const panelApi = readApiFor('usePanel')

const shownAnnouncement = (announcement: AnnouncementStatus, chat: ChatTarget) =>
  announcement.state === 'posted' ? { state: announcement.state, link: messageUrl(chat, announcement.id) } : announcement

/** The procedures: each calls use cases, nothing else (DOT-014). One left out does not compile. */
export const apiRouter = (deps: ApiDeps) => {
  const { config, settings, status, stateOf, hasJoined, rulesQuiz, nextTraining, quizCatalog, dependencies, startedAt, version } = deps

  return panelApi.router({
    me: panelApi.me.handler(({ context: { user } }) => ({ ...user, permissions: permissionsOf(user) })),

    overview: panelApi.overview.handler(async ({ context: { user } }) => {
      const { training, announcement, count, checks } = await status(new Date())
      return {
        training: shownTraining(training, stateOf),
        announcement: shownAnnouncement(announcement, config.telegram.teamChat),
        count: typeof count === 'object' && !training.cancelled ? { count: count.count, threshold: count.threshold } : null,
        joined: !readsOnly(user) && await hasJoined(training.scheduledAt, user.telegramId),
        checks,
        quiz: { enabled: settings().rulesQuiz.enabled, mode: nextTraining.mode(), answerDue: rulesQuiz.answerDue() ?? null, latest: await quizCatalog.latest() ?? null },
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
