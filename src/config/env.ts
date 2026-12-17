import { z } from 'zod'
import { type DateConfig } from '#shared/time'
import { CANCEL_AFTER_REMINDER, DISTINCT_SEASON_STARTS, type TeamSettings, locationSchema, monthDaySchema, practicesSchema } from './teamSettings'

const flag = z.string().transform(value => value === 'true')
const number = z.coerce.number({ error: 'must be a number' })
const required = z.string({ error: 'is required' })

const TIME = '([01]?\\d|2[0-3]):[0-5]\\d'

const PRACTICE = new RegExp(`^[0-6]:${TIME}$`)

const practiceDays = required
  .transform(raw => raw.split(',').map(entry => entry.trim()))
  .pipe(z.array(z.string().regex(PRACTICE, 'must be day:HH:MM,… (day 0-6, Sunday = 0; time 00:00 to 23:59)')))
  .transform(entries => entries.map(entry => {
    const [day, hour, minute] = entry.split(':').map(Number)
    return { day, time: { hour, minute } }
  }))
  .pipe(practicesSchema)

const monthDay = required.regex(/^\d{1,2}:\d{1,2}$/, 'must be month:day')
  .transform((raw): DateConfig => { const [month, day] = raw.split(':').map(Number); return { month, day } })
  .pipe(monthDaySchema)

export interface TrainingLocation {
  name: string;
  url?: string;
}

const LOCATION_LINK = /^\[([^\]]+)\]\(([^)]+)\)$/

/** `[Name](url)` links the name; any other text is the name alone. */
export function parseLocation(raw: string): TrainingLocation {
  const [, name, url] = LOCATION_LINK.exec(raw) ?? []
  return name ? { name, url } : { name: raw }
}

const location = required.trim().min(1, 'must not be blank').transform(parseLocation).pipe(locationSchema)

const groupId = z.string().startsWith('-', 'must be a group or channel (its id starts with "-"), not a private chat with the bot').optional()

const threadId = z.coerce.number({ error: 'must be a topic id' }).int().positive().optional()

const MTPROTO_HELP = 'Get api_id/api_hash from https://my.telegram.org (API development tools), then run `npm run mtproto:login`'

// Keyed by env var name, so every error names its variable
export const envVars = z.object({
  TELEGRAM_BOT_TOKEN: required,
  TEAM_CHAT_ID: required,
  TEAM_CHAT_THREAD_ID: threadId,
  ADMIN_CHAT_ID: required,
  TRAINER_CHAT_ID: required,
  TRAINER_CHAT_THREAD_ID: threadId,
  ENABLE_TRAINER_MESSAGES: flag.default(true),

  TELEGRAM_API_ID: z.coerce.number({ error: `is missing or not a number. ${MTPROTO_HELP}` }).int().positive(),
  TELEGRAM_API_HASH: z.string({ error: `is missing. ${MTPROTO_HELP}` }),
  // A GramJS StringSession is a version byte "1" followed by base64. Caught here because the
  // GramJS constructor otherwise dies with an opaque "Not a valid string".
  TELEGRAM_SESSION: z.string({ error: `is missing. ${MTPROTO_HELP}` })
    .startsWith('1', 'is malformed (it must start with "1"). Re-generate it with `npm run mtproto:login`')
    .min(50, 'looks truncated. Re-generate it with `npm run mtproto:login`'),

  DATABASE_URL: required.startsWith('file:', 'must be a SQLite file URL, e.g. file:./data/dot.db'),
  TRAINING_PURGE_ENABLED: flag.default(false),
  TRAINING_RETENTION_DAYS: number.int().min(1).default(365),

  OLLAMA_ENABLED: flag.default(false),
  OLLAMA_HOST: z.url('must be a valid URL').default('http://localhost:11434'),
  OLLAMA_MODEL: z.string().default('llama3.2:3b'),

  REMINDER_HOURS_BEFORE: number.positive().default(3),
  CANCEL_HOURS_BEFORE: number.positive().default(1),

  WINTER_START_DATE: monthDay,
  WINTER_LOCATION: location,
  WINTER_PRACTICE_DAYS: practiceDays,
  WINTER_MIN_ATTENDANCE: number.int().min(1).default(8),
  WINTER_KEY_MESSAGE_ENABLED: flag.default(true),
  WINTER_THROWING_MINUTES_BEFORE: number.int().min(0).default(0),

  SUMMER_START_DATE: monthDay,
  SUMMER_LOCATION: location,
  SUMMER_PRACTICE_DAYS: practiceDays,
  SUMMER_MIN_ATTENDANCE: number.int().min(1).default(8),
  SUMMER_KEY_MESSAGE_ENABLED: flag.default(true),
  SUMMER_THROWING_MINUTES_BEFORE: number.int().min(0).default(0),

  RULES_QUIZ_ENABLED: flag.default(false),
  // Past quizzes are imported through the MTProto user account, for which a private chat id with the
  // bot is a different chat (its own Saved Messages): they would never be found
  RULES_CHAT_ID: groupId,
  RULES_CHAT_THREAD_ID: threadId,
  RULES_ANSWER_DELAY_MINUTES: number.int().nonnegative().default(60),
  RULES_SIGNALS_EVERY_OTHER: flag.default(false),

  TOURNAMENT_CHAT_ID: groupId,
  TOURNAMENT_CHAT_THREAD_ID: threadId,

  // The shared calendar, off until all three are set. https only: the password goes with each call
  CALENDAR_URL: z.url({ protocol: /^https$/, error: 'must be the calendar\'s https CalDAV link, not its public link' }).transform(url => new URL(url.endsWith('/') ? url : `${url}/`)).optional(),
  CALENDAR_USER: z.string().optional(),
  CALENDAR_PASSWORD: z.string().optional(),

  // The admin panel: off until its URL and the bot's Log in with Telegram credentials (BotFather) are all set
  PANEL_URL: z.url({ protocol: /^https?$/, error: 'must be the panel\'s https URL' }).optional(),
  PANEL_OIDC_CLIENT_ID: z.string().optional(),
  PANEL_OIDC_CLIENT_SECRET: z.string().optional(),
  OWNER_TELEGRAM_ID: z.string().regex(/^\d+$/, 'must be a Telegram user id (digits)').optional(),
  // Alone between the internet and the guest's view of the panel: long enough that nobody guesses it
  PANEL_GUEST_KEY: z.string().regex(/^[\w-]{32,}$/, 'must be at least 32 letters, digits, - or _. Generate it with `openssl rand -hex 32`').optional()
})

const configSchema = envVars
  .refine(env => CANCEL_AFTER_REMINDER.holds({ reminderHoursBefore: env.REMINDER_HOURS_BEFORE, cancelHoursBefore: env.CANCEL_HOURS_BEFORE }), {
    path: ['CANCEL_HOURS_BEFORE'],
    message: CANCEL_AFTER_REMINDER.message
  })
  .refine(env => DISTINCT_SEASON_STARTS.holds(env.WINTER_START_DATE, env.SUMMER_START_DATE), {
    path: ['SUMMER_START_DATE'],
    message: DISTINCT_SEASON_STARTS.message
  })
  .refine(env => !env.RULES_QUIZ_ENABLED || env.RULES_CHAT_ID, { path: ['RULES_CHAT_ID'], message: 'is required when RULES_QUIZ_ENABLED=true' })
  .refine(env => [env.PANEL_OIDC_CLIENT_ID, env.PANEL_OIDC_CLIENT_SECRET].every(value => (value === undefined) === (env.PANEL_URL === undefined)), {
    path: ['PANEL_URL'],
    message: 'PANEL_URL, PANEL_OIDC_CLIENT_ID and PANEL_OIDC_CLIENT_SECRET go together: set all three for the admin panel, or none'
  })
  .refine(env => [env.CALENDAR_USER, env.CALENDAR_PASSWORD].every(value => (value === undefined) === (env.CALENDAR_URL === undefined)), {
    path: ['CALENDAR_URL'],
    message: 'CALENDAR_URL, CALENDAR_USER and CALENDAR_PASSWORD go together: set all three for the shared calendar, or none'
  })
  .transform(env => ({
    telegram: {
      token: env.TELEGRAM_BOT_TOKEN,
      teamChat: { chatId: env.TEAM_CHAT_ID, threadId: env.TEAM_CHAT_THREAD_ID },
      trainerChat: { chatId: env.TRAINER_CHAT_ID, threadId: env.TRAINER_CHAT_THREAD_ID },
      adminChatId: env.ADMIN_CHAT_ID
    },
    mtproto: { apiId: env.TELEGRAM_API_ID, apiHash: env.TELEGRAM_API_HASH, session: env.TELEGRAM_SESSION },
    database: { url: env.DATABASE_URL, purge: { enabled: env.TRAINING_PURGE_ENABLED, retentionDays: env.TRAINING_RETENTION_DAYS } },
    ollama: { host: env.OLLAMA_HOST, model: env.OLLAMA_MODEL },
    rulesChat: env.RULES_CHAT_ID === undefined ? undefined : { chatId: env.RULES_CHAT_ID, threadId: env.RULES_CHAT_THREAD_ID },
    tournamentChat: env.TOURNAMENT_CHAT_ID === undefined ? undefined : { chatId: env.TOURNAMENT_CHAT_ID, threadId: env.TOURNAMENT_CHAT_THREAD_ID },
    sharedCalendar: env.CALENDAR_URL === undefined || env.CALENDAR_USER === undefined || env.CALENDAR_PASSWORD === undefined
      ? undefined
      : { url: env.CALENDAR_URL, user: env.CALENDAR_USER, password: env.CALENDAR_PASSWORD },
    panel: env.PANEL_URL === undefined || env.PANEL_OIDC_CLIENT_ID === undefined || env.PANEL_OIDC_CLIENT_SECRET === undefined
      ? undefined
      : { url: new URL(env.PANEL_URL), clientId: env.PANEL_OIDC_CLIENT_ID, clientSecret: env.PANEL_OIDC_CLIENT_SECRET, ownerTelegramId: env.OWNER_TELEGRAM_ID, guestKey: env.PANEL_GUEST_KEY },
    team: {
      attendance: { reminderHoursBefore: env.REMINDER_HOURS_BEFORE, cancelHoursBefore: env.CANCEL_HOURS_BEFORE },
      seasons: {
        winter: {
          startDate: env.WINTER_START_DATE,
          location: env.WINTER_LOCATION,
          practices: env.WINTER_PRACTICE_DAYS,
          minAttendance: env.WINTER_MIN_ATTENDANCE,
          keyRequestEnabled: env.WINTER_KEY_MESSAGE_ENABLED,
          throwingMinutesBefore: env.WINTER_THROWING_MINUTES_BEFORE
        },
        summer: {
          startDate: env.SUMMER_START_DATE,
          location: env.SUMMER_LOCATION,
          practices: env.SUMMER_PRACTICE_DAYS,
          minAttendance: env.SUMMER_MIN_ATTENDANCE,
          keyRequestEnabled: env.SUMMER_KEY_MESSAGE_ENABLED,
          throwingMinutesBefore: env.SUMMER_THROWING_MINUTES_BEFORE
        }
      },
      enableTrainerMessages: env.ENABLE_TRAINER_MESSAGES,
      llmEnabled: env.OLLAMA_ENABLED,
      rulesQuiz: {
        enabled: env.RULES_QUIZ_ENABLED,
        answerDelayMinutes: env.RULES_ANSWER_DELAY_MINUTES,
        signalsEveryOther: env.RULES_SIGNALS_EVERY_OTHER
      }
    } satisfies TeamSettings
  }))

export type BotConfig = z.output<typeof configSchema>

export type { TeamSettings }

/** The team settings as they stand now: read before each decision, never kept, so a change applies at the next one. */
export type Settings = () => TeamSettings

/** The config, or an error naming every invalid variable. Pure: the caller passes the environment. */
export function loadConfig(env: Record<string, string | undefined>): BotConfig {
  // Compose forwards an unset variable as an empty string: it means unset, so its default applies
  const set = Object.fromEntries(Object.entries(env).filter(([, value]) => value !== ''))
  const result = configSchema.safeParse(set)
  if (result.success) return result.data
  const lines = result.error.issues.map(({ path: [name], message }) => `  • ${String(name)}: ${message}`)
  throw new Error(`Invalid configuration:\n${lines.join('\n')}`)
}
