import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadConfig } from '#config/env'

const VALID = {
  TELEGRAM_BOT_TOKEN: '1000:test-token',
  TEAM_CHAT_ID: '-100',
  ADMIN_CHAT_ID: '-200',
  TRAINER_CHAT_ID: '-300',
  DATABASE_URL: 'file:./data/dot.db',
  WINTER_START_DATE: '9:15',
  WINTER_LOCATION: 'Hall',
  WINTER_PRACTICE_DAYS: '2:20:30,6:21:00',
  SUMMER_START_DATE: '5:20',
  SUMMER_LOCATION: 'Park',
  SUMMER_PRACTICE_DAYS: '0:19:00,3:19:30'
}

const load = (overrides: Record<string, string | undefined> = {}) => loadConfig({ ...VALID, ...overrides })

/** The error message, which must name the variable at fault. */
const failureOf = (overrides: Record<string, string | undefined>): string => {
  try {
    load(overrides)
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
  assert.fail(`accepted ${JSON.stringify(overrides)}`)
}

test('a valid environment loads into typed values', () => {
  const config = load({ TEAM_CHAT_THREAD_ID: '5', TOURNAMENT_CHAT_ID: '-500', TOURNAMENT_CHAT_THREAD_ID: '24', WINTER_LOCATION: '[Hall](https://maps.example/hall)' })

  assert.deepEqual(config.telegram.teamChat, { chatId: '-100', threadId: 5 })
  assert.deepEqual(config.team.seasons.winter.practices[0], { day: 2, time: { hour: 20, minute: 30 } })
  assert.deepEqual(config.team.seasons.winter.startDate, { month: 9, day: 15 })
  assert.deepEqual(config.team.seasons.winter.location, { name: 'Hall', url: 'https://maps.example/hall' })
  assert.deepEqual(config.tournamentChat, { chatId: '-500', threadId: 24 })
  assert.equal(config.rulesChat, undefined)
})

test('unset or empty variables take their defaults', () => {
  for (const value of [undefined, '']) {
    const config = load({ REMINDER_HOURS_BEFORE: value, ENABLE_TRAINER_MESSAGES: value, OLLAMA_MODEL: value })
    assert.equal(config.team.attendance.reminderHoursBefore, 3)
    assert.equal(config.team.enableTrainerMessages, true)
    assert.equal(config.team.llmEnabled, false)
    assert.ok(config.ollama.model.length > 0)
  }
})

test('each invalid value is reported with its exact variable name', () => {
  const cases: Array<[string, Record<string, string | undefined>]> = [
    ['TEAM_CHAT_ID', { TEAM_CHAT_ID: undefined }],
    ['TEAM_CHAT_THREAD_ID', { TEAM_CHAT_THREAD_ID: 'general' }],
    ['OLLAMA_HOST', { OLLAMA_HOST: 'not a url' }],
    ['DATABASE_URL', { DATABASE_URL: 'postgres://db' }],
    ['REMINDER_HOURS_BEFORE', { REMINDER_HOURS_BEFORE: 'three' }],
    ['CANCEL_HOURS_BEFORE', { CANCEL_HOURS_BEFORE: '5' }],
    ['WINTER_START_DATE', { WINTER_START_DATE: '2:31' }],
    ['SUMMER_START_DATE', { SUMMER_START_DATE: '9:15' }],
    ['SUMMER_LOCATION', { SUMMER_LOCATION: '  ' }],
    ['WINTER_LOCATION', { WINTER_LOCATION: '[Hall](not a url)' }],
    ['WINTER_PRACTICE_DAYS', { WINTER_PRACTICE_DAYS: '2:99:99' }],
    ['SUMMER_PRACTICE_DAYS', { SUMMER_PRACTICE_DAYS: '0:18:00,0:19:00' }],
    ['WINTER_MIN_ATTENDANCE', { WINTER_MIN_ATTENDANCE: '0' }],
    ['SUMMER_THROWING_MINUTES_BEFORE', { SUMMER_THROWING_MINUTES_BEFORE: '-5' }],
    ['RULES_CHAT_ID', { RULES_QUIZ_ENABLED: 'true' }],
    ['RULES_CHAT_ID', { RULES_CHAT_ID: '12345' }],
    ['TOURNAMENT_CHAT_ID', { TOURNAMENT_CHAT_ID: '12345' }],
    ['RULES_ANSWER_DELAY_MINUTES', { RULES_ANSWER_DELAY_MINUTES: '1.5' }]
  ]
  for (const [name, overrides] of cases) {
    assert.match(failureOf(overrides), new RegExp(`\\b${name}:`), name)
  }
})

test('a time off the clock and a date that does not exist every year are rejected', () => {
  for (const time of ['99:99', '24:00', '12:60']) failureOf({ WINTER_PRACTICE_DAYS: `2:${time}` })
  for (const date of ['2:31', '2:29', '13:1', '4:31']) failureOf({ WINTER_START_DATE: date })
})

test('a boolean set to anything but true is false', () => {
  for (const value of ['false', 'False', '0', 'yes', 'TRUE']) {
    assert.equal(load({ ENABLE_TRAINER_MESSAGES: value }).team.enableTrainerMessages, false, value)
  }
  assert.equal(load({ OLLAMA_ENABLED: 'true' }).team.llmEnabled, true)
})

test('training rows are kept a year unless TRAINING_RETENTION_DAYS says otherwise, a whole number of days from 1', () => {
  assert.equal(load({}).database.purge.retentionDays, 365)
  assert.equal(load({ TRAINING_RETENTION_DAYS: '14' }).database.purge.retentionDays, 14)
  for (const days of ['0', '-1', '1.5', 'a year']) assert.throws(() => load({ TRAINING_RETENTION_DAYS: days }), /TRAINING_RETENTION_DAYS/, days)
})

test('a season can have a single practice', () => {
  assert.equal(load({ WINTER_PRACTICE_DAYS: '2:20:30' }).team.seasons.winter.practices.length, 1)
})

test('every invalid variable is reported at once', () => {
  const message = failureOf({ TEAM_CHAT_ID: undefined, WINTER_PRACTICE_DAYS: '2:99:99' })
  assert.match(message, /TEAM_CHAT_ID:/)
  assert.match(message, /WINTER_PRACTICE_DAYS:/)
})

test('the admin panel is off until its URL and both OIDC credentials are set, and half of them is an error', () => {
  assert.equal(load({}).panel, undefined)
  const panel = load({ PANEL_URL: 'https://dot.example', PANEL_OIDC_CLIENT_ID: '42', PANEL_OIDC_CLIENT_SECRET: 's', OWNER_TELEGRAM_ID: '7' }).panel
  assert.equal(panel?.url.origin, 'https://dot.example')
  assert.equal(panel?.ownerTelegramId, '7')
  assert.match(failureOf({ PANEL_URL: 'https://dot.example' }), /PANEL_URL:/)
  assert.match(failureOf({ OWNER_TELEGRAM_ID: '@leo' }), /OWNER_TELEGRAM_ID:/)
  assert.match(failureOf({ PANEL_GUEST_KEY: 'guessable' }), /PANEL_GUEST_KEY:/)
})

test('the shared calendar\'s public link stands alone, and only as an https link', () => {
  assert.equal(load({}).sharedCalendarLink, undefined)
  assert.equal(load({ CALENDAR_PUBLIC_URL: 'https://cloud.example/p/abc' }).sharedCalendarLink, 'https://cloud.example/p/abc')
  for (const link of ['http://cloud.example/p/abc', 'javascript:alert(1)']) assert.match(failureOf({ CALENDAR_PUBLIC_URL: link }), /CALENDAR_PUBLIC_URL:/)
})

test('the shared calendar is off until its link, user and password are all set, and takes an https link with or without a final slash', () => {
  assert.equal(load({}).sharedCalendar, undefined)
  const credentials = { CALENDAR_USER: 'dot', CALENDAR_PASSWORD: 'app-password' }
  for (const link of ['https://cloud.example/dav/team', 'https://cloud.example/dav/team/']) {
    assert.equal(load({ ...credentials, CALENDAR_URL: link }).sharedCalendar?.url.href, 'https://cloud.example/dav/team/')
  }
  assert.match(failureOf(credentials), /CALENDAR_URL:/)
  assert.match(failureOf({ CALENDAR_URL: 'https://cloud.example/dav/team' }), /CALENDAR_URL:/)
  assert.match(failureOf({ ...credentials, CALENDAR_URL: 'http://cloud.example/dav/team' }), /CALENDAR_URL:/)
})
