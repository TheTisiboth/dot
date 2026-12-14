import { type BotSettings, type TeamSettings, type TrainingSettings } from '#config/teamSettings'
import { type ChatTarget } from '#shared/chat'
import { type PanelUser } from '#panel/domain/access'
import { type AuditLog, type SettingsStore } from '#panel/ports'

interface SettingsDeps {
  store: SettingsStore;
  audit: AuditLog;
  /** Why a save must wait for a training the team counts on, if it must. */
  conflict: (next: TeamSettings, now: Date) => Promise<string | undefined>;
  /** Makes what was armed from the old settings follow the new ones: crons, attendance checks. */
  rearm: (now: Date) => Promise<void>;
  /** RULES_CHAT_ID: without it the quiz has nowhere to post, so it cannot be turned on. */
  rulesChat: ChatTarget | undefined;
}

/** A save of one half of the settings, the other kept: stored (or refused, changing nothing), audited with before and after, then re-armed. */
export const updateSettings = ({ store, audit, conflict, rearm, rulesChat }: SettingsDeps) => async (half: TrainingSettings | BotSettings, { telegramId, name }: PanelUser, now: Date): Promise<{ refused: string } | { settings: TeamSettings }> => {
  if ('rulesQuiz' in half && half.rulesQuiz.enabled && !rulesChat) return { refused: 'the rules quiz needs RULES_CHAT_ID in the bot\'s environment' }
  const before = store.current()
  const next = { ...before, ...half }
  const refused = await conflict(next, now)
  if (refused) return { refused }
  await store.save(next)
  const after = store.current()
  await audit({ at: now, user: { telegramId, name }, action: 'updateSettings', before, after })
  await rearm(now)
  return { settings: after }
}
