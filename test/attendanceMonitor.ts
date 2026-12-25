import { llmWriter } from '#adapters/ollama/llmWriter'
import { timer } from '#adapters/scheduler/timer'
import { senderFor } from '#adapters/telegram/sender'
import { type BotConfig } from '#config/env'
import { type AttendanceDeps, AttendanceMonitor } from '#training/application/attendance'
import { trainingMessages } from '#training/application/messages'
import { failureAlert } from '#shared/report'
import { type TestConfig, calendarOf } from './fixtures/config'
import { makeFakeTrainingHistory, makeFakeTrainingStore } from './fakes/trainingHistory'

/** The bot's messages without an LLM. */
export const templateMessages = (config: Pick<BotConfig, 'ollama'>) => trainingMessages(llmWriter(config.ollama, null, () => true))

/** The attendance checks wired as in app.ts, on fakes but for what the test gives. */
export const attendanceMonitor = ({ config, api, ...given }: { config: TestConfig; api: Parameters<typeof senderFor>[0] } & Partial<Omit<AttendanceDeps, 'config' | 'messenger'>>) => {
  return new AttendanceMonitor({
    config, settings: () => config.team, calendar: calendarOf(config), messages: templateMessages(config), history: makeFakeTrainingHistory(),
    messenger: senderFor(api), timer, store: makeFakeTrainingStore(), alertFailures: failureAlert(senderFor(api)({ chatId: config.telegram.adminChatId }).plain), ...given
  })
}
