import { type BotConfig, type TeamSettings, loadConfig } from '#config/env'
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
  // Not ./data: at its start the app clears the unused uploads next to its database, which there are the local bot's
  DATABASE_URL: 'file:./data/test/test.db',
  RULES_CHAT_ID: '-400',
  RULES_CHAT_THREAD_ID: '7',
  PANEL_URL: 'https://panel.example',
  PANEL_OIDC_CLIENT_ID: 'test-client',
  PANEL_OIDC_CLIENT_SECRET: 'test-secret'
}

/** `day:HH:MM,…` as a week's trainings, e.g. `2:20:30,6:21:00`: Tuesday 20:30, Saturday 21:00. */
export const practices = (week: string) => week.split(',').map(entry => {
  const [day, hour, minute] = entry.split(':').map(Number)
  return { day, time: { hour, minute } }
})

type Season = TeamSettings['seasons']['winter']
const season = (startDate: Season['startDate'], location: string, week: string): Season =>
  ({ startDate, location: { name: location }, practices: practices(week), minAttendance: 8, keyRequestEnabled: true, throwingMinutesBefore: 0 })

// The team settings of every test, as the database serves them to the bot
const TEST_TEAM: TeamSettings = {
  attendance: { postsEnabled: true, reminderEnabled: true, reminderHoursBefore: 3, cancelNoticeEnabled: true, cancelHoursBefore: 1, trainerRequestEnabled: true },
  seasons: { winter: season({ month: 9, day: 15 }, 'Hall', '2:20:30,6:21:00'), summer: season({ month: 5, day: 20 }, 'Park', '0:19:00,3:19:30') },
  rulesQuiz: { enabled: true, mode: 'outdoor', answerDelayMinutes: 60, signalsEveryOther: false, requestNoticesEnabled: true },
  tournaments: { postsEnabled: true, deadlineReminderEnabled: true, reminderDaysBefore: 7 },
  tactics: { postsEnabled: true },
  llmEnabled: false,
  purge: { enabled: false, retentionDays: 365 }
}

/** Changes to the test team settings: a season's fields, or any other setting. */
export type TeamChanges = Partial<Omit<TeamSettings, 'seasons'>> & { winter?: Partial<Season>; summer?: Partial<Season> }

/** A fresh config from the test environment, `env` overriding some of its variables, with the team settings `team` changes. */
export const testConfig = (env: Record<string, string> = {}, { winter, summer, ...team }: TeamChanges = {}) => ({
  ...loadConfig({ ...TEST_ENV, ...env }),
  team: {
    ...TEST_TEAM,
    ...team,
    seasons: { winter: { ...TEST_TEAM.seasons.winter, ...winter }, summer: { ...TEST_TEAM.seasons.summer, ...summer } }
  }
})

/** A test config: the bot's, with the team settings it reads from the database. */
export type TestConfig = BotConfig & { team: TeamSettings }

/** The calendar over `config`'s seasons, these overrides and extra trainings, as app.ts builds it. */
export const calendarOf = (config: TestConfig, overrides: readonly TrainingOverride[] = [], extras: readonly ExtraTraining[] = []) => trainingCalendar(() => config.team, () => overrides, () => extras)

/** An override of `training` as /cancel sets it. */
export const cancelled = ({ scheduledAt }: Pick<Training, 'scheduledAt'>): TrainingOverride => ({ trainingAt: scheduledAt, cancelled: true })

/** An override of `training` as /move sets it: a new start that day, and a place if given. */
export const movedTo = (time: TimeOfDay, place?: string) => ({ scheduledAt }: Pick<Training, 'scheduledAt'>): TrainingOverride =>
  ({ trainingAt: scheduledAt, cancelled: false, startsAt: atTime(scheduledAt, time), ...(place && { location: { name: place } }) })

/** The calendar with `override` set on the training next after now, the clock being mocked already. */
export const calendarWith = (config: TestConfig, override?: (training: Training) => TrainingOverride) =>
  calendarOf(config, override ? [override(calendarOf(config).nextTraining(new Date()))] : [])
