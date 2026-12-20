import { z } from 'zod'
import { type TeamSettings } from './teamSettings'

const flag = z.string().transform(value => value === 'true')
const number = z.coerce.number({ error: 'must be a number' })
const required = z.string({ error: 'is required' })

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

const groupId = z.string().startsWith('-', 'must be a group or channel (its id starts with "-"), not a private chat with the bot').optional()

const threadId = z.coerce.number({ error: 'must be a topic id' }).int().positive().optional()

// Secrets, chat ids and infrastructure only: the team settings are set on the panel (ADR DOT-003)
// Keyed by env var name, so every error names its variable
export const envVars = z.object({
  TELEGRAM_BOT_TOKEN: required,
  TEAM_CHAT_ID: required,
  TEAM_CHAT_THREAD_ID: threadId,
  ADMIN_CHAT_ID: required,
  TRAINER_CHAT_ID: required,
  TRAINER_CHAT_THREAD_ID: threadId,

  DATABASE_URL: required.startsWith('file:', 'must be a SQLite file URL, e.g. file:./data/dot.db'),
  TRAINING_PURGE_ENABLED: flag.default(false),
  TRAINING_RETENTION_DAYS: number.int().min(1).default(365),

  OLLAMA_HOST: z.url('must be a valid URL').default('http://localhost:11434'),
  OLLAMA_MODEL: z.string().default('llama3.2:3b'),

  RULES_CHAT_ID: groupId,
  RULES_CHAT_THREAD_ID: threadId,

  TOURNAMENT_CHAT_ID: groupId,
  TOURNAMENT_CHAT_THREAD_ID: threadId,

  // The shared calendar, off until all three are set. https only: the password goes with each call
  CALENDAR_URL: z.url({ protocol: /^https$/, error: 'must be the calendar\'s https CalDAV link, not its public link' }).transform(url => new URL(url.endsWith('/') ? url : `${url}/`)).optional(),
  CALENDAR_USER: z.string().optional(),
  CALENDAR_PASSWORD: z.string().optional(),
  CALENDAR_PUBLIC_URL: z.url({ protocol: /^https$/, error: 'must be the calendar\'s https public link' }).optional(),

  // The admin panel, where the team settings are set: its URL and the bot's Log in with Telegram credentials (BotFather)
  PANEL_URL: required.pipe(z.url({ protocol: /^https?$/, error: 'must be the panel\'s https URL' })),
  PANEL_OIDC_CLIENT_ID: required,
  PANEL_OIDC_CLIENT_SECRET: required,
  OWNER_TELEGRAM_ID: z.string().regex(/^\d+$/, 'must be a Telegram user id (digits)').optional(),
  // Alone between the internet and the guest's view of the panel: long enough that nobody guesses it
  PANEL_GUEST_KEY: z.string().regex(/^[\w-]{32,}$/, 'must be at least 32 letters, digits, - or _. Generate it with `openssl rand -hex 32`').optional()
})

const configSchema = envVars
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
    database: { url: env.DATABASE_URL, purge: { enabled: env.TRAINING_PURGE_ENABLED, retentionDays: env.TRAINING_RETENTION_DAYS } },
    ollama: { host: env.OLLAMA_HOST, model: env.OLLAMA_MODEL },
    rulesChat: env.RULES_CHAT_ID === undefined ? undefined : { chatId: env.RULES_CHAT_ID, threadId: env.RULES_CHAT_THREAD_ID },
    tournamentChat: env.TOURNAMENT_CHAT_ID === undefined ? undefined : { chatId: env.TOURNAMENT_CHAT_ID, threadId: env.TOURNAMENT_CHAT_THREAD_ID },
    sharedCalendar: env.CALENDAR_URL === undefined || env.CALENDAR_USER === undefined || env.CALENDAR_PASSWORD === undefined
      ? undefined
      : { url: env.CALENDAR_URL, user: env.CALENDAR_USER, password: env.CALENDAR_PASSWORD },
    sharedCalendarLink: env.CALENDAR_PUBLIC_URL,
    panel: { url: new URL(env.PANEL_URL), clientId: env.PANEL_OIDC_CLIENT_ID, clientSecret: env.PANEL_OIDC_CLIENT_SECRET, ownerTelegramId: env.OWNER_TELEGRAM_ID, guestKey: env.PANEL_GUEST_KEY }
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
