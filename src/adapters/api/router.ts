import { ORPCError, implement } from '@orpc/server'
import { type Authentication } from '#panel/application/access'
import { type TrainingStatus, type TrainingStatusReader } from '#training/application/status'
import { type RulesQuizService } from '#quiz/application/service'
import { type NextTraining } from '#quiz/ports'
import type { BotConfig, Settings } from '#config/env'
import { type ChatTarget, messageUrl } from '#shared/chat'
import { contract } from './contract'

// The /health probes' shape, declared here: adapters never import each other
interface Check { status: 'ok' | 'disabled' | 'down'; error?: string }

export interface ApiDeps {
  config: Pick<BotConfig, 'telegram'>;
  settings: Settings;
  status: TrainingStatusReader;
  rulesQuiz: Pick<RulesQuizService, 'answerDue'>;
  nextTraining: NextTraining;
  dependencies: () => Promise<Record<string, Check>>;
  startedAt: Date;
  version: string;
}

const announcementOf = ({ training, nextAnnouncement, announcementId, count }: TrainingStatus, chat: ChatTarget) => {
  if (announcementId !== undefined) return { state: 'posted' as const, link: messageUrl(chat, announcementId) }
  if (nextAnnouncement.training.scheduledAt.getTime() === training.scheduledAt.getTime()) return { state: 'due' as const, at: nextAnnouncement.announcesAt }
  return { state: count === 'unreadable' ? 'unreadable' as const : 'missing' as const }
}

const api = implement(contract)
  .$context<{ authentication: Authentication }>()
  // Every procedure needs a live session of someone still in the admin chat
  .use(({ context: { authentication }, next }) => {
    if ('refused' in authentication) throw new ORPCError(authentication.refused === 'unauthenticated' ? 'UNAUTHORIZED' : 'FORBIDDEN')
    return next({ context: { user: authentication.user } })
  })

/** The procedures: each calls use cases, nothing else (DOT-014). */
export const apiRouter = ({ config, settings, status, rulesQuiz, nextTraining, dependencies, startedAt, version }: ApiDeps) => api.router({
  me: api.me.handler(({ context }) => context.user),

  overview: api.overview.handler(async () => {
    const health = await dependencies()
    const now = new Date()
    const current = await status(health.mtproto?.status === 'ok', now)
    const { training, state, count, checks } = current
    return {
      training: { startsAt: training.startsAt, location: training.location, season: training.season, state },
      announcement: announcementOf(current, config.telegram.teamChat),
      count: typeof count === 'object' ? { count: count.count, threshold: count.threshold } : null,
      checks,
      quiz: { enabled: settings().rulesQuiz.enabled, mode: nextTraining.mode(), answerDue: rulesQuiz.answerDue() ?? null },
      health,
      version,
      startedAt
    }
  })
})
