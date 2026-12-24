import { type BotSettings, type TeamSettings, type TrainerSettings } from '#config/teamSettings'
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
export const updateSettings = ({ store, audit, conflict, rearm, rulesChat }: SettingsDeps) => async (half: TrainerSettings | BotSettings, { telegramId, name }: PanelUser, now: Date): Promise<{ refused: string } | { settings: TeamSettings }> => {
  const before = store.current()
  // Only turning it on: left on when the chat went away, it must not keep the other settings from being saved
  if ('rulesQuiz' in half && half.rulesQuiz.enabled && !before.rulesQuiz.enabled && !rulesChat) return { refused: 'the rules quiz needs RULES_CHAT_ID in the bot\'s environment' }
  const next = { ...before, ...half }
  const refused = await conflict(next, now)
  if (refused) return { refused }
  await store.save(next)
  const after = store.current()
  await audit({ at: now, user: { telegramId, name }, action: 'updateSettings', before, after })
  await rearm(now)
  return { settings: after }
}
