import { type TeamSettings } from '#config/teamSettings'
import { type ChatTarget } from '#shared/chat'
import { type PanelUser } from '#panel/domain/access'
import { type AuditLog, type SettingsStore } from '#panel/ports'

interface SettingsDeps {
  store: SettingsStore;
  audit: AuditLog;
  /** Makes what was armed from the old settings follow the new ones: crons, attendance checks. */
  rearm: (now: Date) => Promise<void>;
  /** RULES_CHAT_ID: without it the quiz has nowhere to post, so it cannot be turned on. */
  rulesChat: ChatTarget | undefined;
}

/** An admin's save: stored (or refused, changing nothing), audited with before and after, then re-armed. */
export const updateSettings = ({ store, audit, rearm, rulesChat }: SettingsDeps) => async (next: TeamSettings, { telegramId, name }: PanelUser, now: Date): Promise<{ refused: string } | { settings: TeamSettings }> => {
  if (next.rulesQuiz.enabled && !rulesChat) return { refused: 'the rules quiz needs RULES_CHAT_ID in the bot\'s environment' }
  const before = store.current()
  await store.save(next)
  const after = store.current()
  await audit({ at: now, user: { telegramId, name }, action: 'updateSettings', before, after })
  await rearm(now)
  return { settings: after }
}
