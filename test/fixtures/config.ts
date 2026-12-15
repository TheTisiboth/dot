import { type BotConfig, loadConfig } from '#config/env'
import { type Training, trainingCalendar } from '#training/domain/calendar'
import { type TimeOfDay, atTime } from '#shared/time'
import { type TrainingOverride } from '#training/domain/overrides'
import { type ExtraTraining } from '#training/domain/extraTraining'

// The whole environment of a test: neither .env nor the shell reach it
const TEST_ENV = {
  TELEGRAM_BOT_TOKEN: '1000:test-token',
  TEAM_CHAT_ID: '-100',
  ADMIN_CHAT_ID: '-200',
  TRAINER_CHAT_ID: '-300',
  TELEGRAM_API_ID: '1',
  TELEGRAM_API_HASH: 'hash',
  TELEGRAM_SESSION: `1${'A'.repeat(60)}`,
  DATABASE_URL: 'file:./data/test.db',
  WINTER_START_DATE: '9:15',
  WINTER_LOCATION: 'Hall',
  WINTER_PRACTICE_DAYS: '2:20:30,6:21:00',
  SUMMER_START_DATE: '5:20',
  SUMMER_LOCATION: 'Park',
  SUMMER_PRACTICE_DAYS: '0:19:00,3:19:30',
  RULES_QUIZ_ENABLED: 'true',
  RULES_CHAT_ID: '-400',
  RULES_CHAT_THREAD_ID: '7'
}

/** A fresh config from the test environment, `env` overriding some of its variables. */
export const testConfig = (env: Record<string, string> = {}) => loadConfig({ ...TEST_ENV, ...env })

/** The calendar over `config`'s seasons, these overrides and extra trainings, as app.ts builds it. */
export const calendarOf = (config: BotConfig, overrides: readonly TrainingOverride[] = [], extras: readonly ExtraTraining[] = []) => trainingCalendar(() => config.team, () => overrides, () => extras)

/** An override of `training` as /cancel sets it. */
export const cancelled = ({ scheduledAt }: Pick<Training, 'scheduledAt'>): TrainingOverride => ({ trainingAt: scheduledAt, cancelled: true })

/** An override of `training` as /move sets it: a new start that day, and a place if given. */
export const movedTo = (time: TimeOfDay, place?: string) => ({ scheduledAt }: Pick<Training, 'scheduledAt'>): TrainingOverride =>
  ({ trainingAt: scheduledAt, cancelled: false, startsAt: atTime(scheduledAt, time), ...(place && { location: { name: place } }) })

/** The calendar with `override` set on the training next after now, the clock being mocked already. */
export const calendarWith = (config: BotConfig, override?: (training: Training) => TrainingOverride) =>
  calendarOf(config, override ? [override(calendarOf(config).nextTraining(new Date()))] : [])
