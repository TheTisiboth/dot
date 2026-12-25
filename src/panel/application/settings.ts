import { createHash } from 'node:crypto'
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

export const trainerHalf = ({ attendance, seasons, trainingBreak, rulesQuiz, tournaments, tactics }: TeamSettings): TrainerSettings => ({ attendance, seasons, trainingBreak, rulesQuiz, tournaments, tactics })
export const botHalf = ({ llmEnabled, purge, sharedCalendarLink }: TeamSettings): BotSettings => ({ llmEnabled, purge, sharedCalendarLink })

/** Differs once the half does: nothing to store, and saving one half leaves the other's as it is. */
export const versionOf = (half: TrainerSettings | BotSettings): string => createHash('sha256').update(JSON.stringify(half)).digest('hex')

/** A save of one half of the settings, opened at `version`, the other kept: stored (or refused, changing nothing), audited with before and after, then re-armed. */
export const updateSettings = ({ store, audit, conflict, rearm, rulesChat }: SettingsDeps) => async (half: TrainerSettings | BotSettings, version: string, { telegramId, name }: PanelUser, now: Date): Promise<{ refused: string } | { settings: TeamSettings }> => {
  const before = store.current()
  if (version !== versionOf('attendance' in half ? trainerHalf(before) : botHalf(before))) return { refused: 'someone changed these settings since you opened them. Reload the page to see them, then make your change again' }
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
