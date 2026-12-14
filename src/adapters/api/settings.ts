import { type updateSettings } from '#panel/application/settings'
import { type PanelUser } from '#panel/domain/access'
import { type SettingsStore } from '#panel/ports'
import type { TeamSettings } from '#config/env'
import { apiFor, refusal } from './procedures'

const trainingReadApi = apiFor('seeTrainingSettings')
const trainingApi = apiFor('editTrainingSettings')
const botReadApi = apiFor('seeBotSettings')
const botApi = apiFor('editBotSettings')

export interface SettingsDeps {
  settingsStore: Pick<SettingsStore, 'current'>;
  updateSettings: ReturnType<typeof updateSettings>;
}

const trainingHalf = ({ attendance, seasons }: TeamSettings) => ({ attendance, seasons })
const botHalf = ({ enableTrainerMessages, llmEnabled, rulesQuiz }: TeamSettings) => ({ enableTrainerMessages, llmEnabled, rulesQuiz })

export const settingsProcedures = ({ settingsStore, updateSettings }: SettingsDeps) => {
  const saved = async (half: Parameters<typeof updateSettings>[0], user: PanelUser): Promise<TeamSettings> => {
    const result = await updateSettings(half, user, new Date())
    if ('refused' in result) throw refusal(result.refused)
    return result.settings
  }

  return {
    trainingSettings: trainingReadApi.trainingSettings.handler(() => trainingHalf(settingsStore.current())),

    updateTrainingSettings: trainingApi.updateTrainingSettings.handler(async ({ input, context: { user } }) => trainingHalf(await saved(input, user))),

    botSettings: botReadApi.botSettings.handler(() => botHalf(settingsStore.current())),

    updateBotSettings: botApi.updateBotSettings.handler(async ({ input, context: { user } }) => botHalf(await saved(input, user)))
  }
}
