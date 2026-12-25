import { botHalf, trainerHalf, type updateSettings, versionOf } from '#panel/application/settings'
import { type PanelUser } from '#panel/domain/access'
import { type SettingsStore } from '#panel/ports'
import type { BotSettings, TeamSettings, TrainerSettings } from '#config/teamSettings'
import { apiFor, readApiFor, unlessRefused } from './procedures'

const trainerReadApi = readApiFor('editTrainerSettings')
const trainerApi = apiFor('editTrainerSettings')
const botApi = apiFor('editBotSettings')

export interface SettingsDeps {
  settingsStore: Pick<SettingsStore, 'current'>;
  updateSettings: ReturnType<typeof updateSettings>;
}

const versioned = <Half extends TrainerSettings | BotSettings>(half: Half) => ({ ...half, version: versionOf(half) })

export const settingsProcedures = ({ settingsStore, updateSettings }: SettingsDeps) => {
  const saved = async (half: TrainerSettings | BotSettings, version: string, user: PanelUser): Promise<TeamSettings> => {
    return unlessRefused(await updateSettings(half, version, user, new Date())).settings
  }

  return {
    trainerSettings: trainerReadApi.trainerSettings.handler(() => versioned(trainerHalf(settingsStore.current()))),

    // A break taken away arrives without its key: it must clear the stored one, not keep it
    updateTrainerSettings: trainerApi.updateTrainerSettings.handler(async ({ input: { version, ...half }, context: { user } }) => versioned(trainerHalf(await saved({ trainingBreak: undefined, ...half }, version, user)))),

    botSettings: botApi.botSettings.handler(() => versioned(botHalf(settingsStore.current()))),

    // An emptied link arrives without its key: it must clear the stored one, not keep it
    updateBotSettings: botApi.updateBotSettings.handler(async ({ input: { version, ...half }, context: { user } }) => versioned(botHalf(await saved({ sharedCalendarLink: undefined, ...half }, version, user))))
  }
}
