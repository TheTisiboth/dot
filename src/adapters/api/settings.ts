import { type updateSettings } from '#panel/application/settings'
import { type PanelUser } from '#panel/domain/access'
import { type SettingsStore } from '#panel/ports'
import type { TeamSettings } from '#config/env'
import { apiFor, readApiFor, refusal } from './procedures'

const trainingReadApi = readApiFor('editTrainingSettings')
const trainingApi = apiFor('editTrainingSettings')
const botApi = apiFor('editBotSettings')

export interface SettingsDeps {
  settingsStore: Pick<SettingsStore, 'current'>;
  updateSettings: ReturnType<typeof updateSettings>;
}

const trainingHalf = ({ attendance, seasons }: TeamSettings) => ({ attendance, seasons })
const botHalf = ({ enableTrainerMessages, llmEnabled, rulesQuiz, purge, sharedCalendarLink }: TeamSettings) => ({ enableTrainerMessages, llmEnabled, rulesQuiz, purge, sharedCalendarLink })

export const settingsProcedures = ({ settingsStore, updateSettings }: SettingsDeps) => {
  const saved = async (half: Parameters<typeof updateSettings>[0], user: PanelUser): Promise<TeamSettings> => {
    const result = await updateSettings(half, user, new Date())
    if ('refused' in result) throw refusal(result.refused)
    return result.settings
  }

  return {
    trainingSettings: trainingReadApi.trainingSettings.handler(() => trainingHalf(settingsStore.current())),

    updateTrainingSettings: trainingApi.updateTrainingSettings.handler(async ({ input, context: { user } }) => trainingHalf(await saved(input, user))),

    botSettings: botApi.botSettings.handler(() => botHalf(settingsStore.current())),

    // An emptied link arrives without its key: it must clear the stored one, not keep it
    updateBotSettings: botApi.updateBotSettings.handler(async ({ input, context: { user } }) => botHalf(await saved({ sharedCalendarLink: undefined, ...input }, user)))
  }
}
