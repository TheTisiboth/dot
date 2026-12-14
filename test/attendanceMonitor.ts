import { llmWriter } from '#adapters/ollama/llmWriter'
import { timer } from '#adapters/scheduler/timer'
import { senderFor } from '#adapters/telegram/sender'
import { type BotConfig } from '#config/env'
import { type AttendanceDeps, AttendanceMonitor } from '#training/application/attendance'
import { trainingMessages } from '#training/application/messages'
import { calendarOf } from './fixtures/config'
import { makeFakeTrainingHistory, makeFakeTrainingStore } from './fakes/trainingHistory'

/** The bot's messages without an LLM. */
export const templateMessages = (config: Pick<BotConfig, 'ollama'>) => trainingMessages(llmWriter(config.ollama, null, () => true))

/** The attendance checks wired as in app.ts, on fakes but for what the test gives; one history answers both the checks and the replies, unless told apart. */
export const attendanceMonitor = ({ config, api, ...given }: { config: BotConfig; api: Parameters<typeof senderFor>[0] } & Partial<Omit<AttendanceDeps, 'config' | 'messenger'>>) => {
  const history = given.history ?? makeFakeTrainingHistory()
  return new AttendanceMonitor({
    config, settings: () => config.team, calendar: calendarOf(config), messages: templateMessages(config), history, liveHistory: history,
    messenger: senderFor(api), timer, store: makeFakeTrainingStore(), ...given
  })
}
