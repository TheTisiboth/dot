import { type updateSettings } from '#panel/application/settings'
import { type PanelUser } from '#panel/domain/access'
import { type SettingsStore } from '#panel/ports'
import type { TeamSettings } from '#config/env'
import { apiFor, readApiFor, unlessRefused } from '#adapters/api/procedures'

const trainerReadApi = readApiFor('editTrainerSettings')
const trainerApi = apiFor('editTrainerSettings')
const botApi = apiFor('editBotSettings')

export interface SettingsDeps {
  settingsStore: Pick<SettingsStore, 'current'>;
  updateSettings: ReturnType<typeof updateSettings>;
}

const trainerHalf = ({ attendance, seasons, trainingBreak, rulesQuiz, tournaments, tactics }: TeamSettings) => ({ attendance, seasons, trainingBreak, rulesQuiz, tournaments, tactics })
const botHalf = ({ llmEnabled, purge, sharedCalendarLink }: TeamSettings) => ({ llmEnabled, purge, sharedCalendarLink })

export const settingsProcedures = ({ settingsStore, updateSettings }: SettingsDeps) => {
  const saved = async (half: Parameters<typeof updateSettings>[0], user: PanelUser): Promise<TeamSettings> => {
    return unlessRefused(await updateSettings(half, user, new Date())).settings
  }

  return {
    trainerSettings: trainerReadApi.trainerSettings.handler(() => trainerHalf(settingsStore.current())),

    // A break taken away arrives without its key: it must clear the stored one, not keep it
    updateTrainerSettings: trainerApi.updateTrainerSettings.handler(async ({ input, context: { user } }) => trainerHalf(await saved({ trainingBreak: undefined, ...input }, user))),

    botSettings: botApi.botSettings.handler(() => botHalf(settingsStore.current())),

    // An emptied link arrives without its key: it must clear the stored one, not keep it
    updateBotSettings: botApi.updateBotSettings.handler(async ({ input, context: { user } }) => botHalf(await saved({ sharedCalendarLink: undefined, ...input }, user)))
  }
}
