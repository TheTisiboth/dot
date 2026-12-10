import { type TeamSettings } from '#config/teamSettings'
import { type PanelUser } from '#panel/domain/access'
import { type AuditLog, type SettingsStore } from '#panel/ports'

interface SettingsDeps {
  store: SettingsStore;
  audit: AuditLog;
  /** Makes what was armed from the old settings follow the new ones: crons, attendance checks. */
  rearm: (now: Date) => Promise<void>;
}

/** An admin's save: stored (or refused, changing nothing), audited with before and after, then re-armed. */
export const updateSettings = ({ store, audit, rearm }: SettingsDeps) => async (next: TeamSettings, { telegramId, name }: PanelUser, now: Date): Promise<TeamSettings> => {
  const before = store.current()
  await store.save(next)
  const after = store.current()
  await audit({ at: now, user: { telegramId, name }, action: 'updateSettings', before, after })
  await rearm(now)
  return after
}
