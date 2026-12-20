import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadConfig } from '#config/env'

const VALID = {
  TELEGRAM_BOT_TOKEN: '1000:test-token',
  TEAM_CHAT_ID: '-100',
  ADMIN_CHAT_ID: '-200',
  TRAINER_CHAT_ID: '-300',
  DATABASE_URL: 'file:./data/dot.db',
  PANEL_URL: 'https://dot.example',
  PANEL_OIDC_CLIENT_ID: '42',
  PANEL_OIDC_CLIENT_SECRET: 's'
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
  const config = load({ TEAM_CHAT_THREAD_ID: '5', TOURNAMENT_CHAT_ID: '-500', TOURNAMENT_CHAT_THREAD_ID: '24' })

  assert.deepEqual(config.telegram.teamChat, { chatId: '-100', threadId: 5 })
  assert.deepEqual(config.tournamentChat, { chatId: '-500', threadId: 24 })
  assert.equal(config.rulesChat, undefined)
})

test('unset or empty variables take their defaults', () => {
  for (const value of [undefined, '']) {
    const config = load({ TRAINING_PURGE_ENABLED: value, TRAINING_RETENTION_DAYS: value, OLLAMA_MODEL: value })
    assert.equal(config.database.purge.enabled, false)
    assert.equal(config.database.purge.retentionDays, 365)
    assert.ok(config.ollama.model.length > 0)
  }
})

test('each invalid value is reported with its exact variable name', () => {
  const cases: Array<[string, Record<string, string | undefined>]> = [
    ['TEAM_CHAT_ID', { TEAM_CHAT_ID: undefined }],
    ['TEAM_CHAT_THREAD_ID', { TEAM_CHAT_THREAD_ID: 'general' }],
    ['OLLAMA_HOST', { OLLAMA_HOST: 'not a url' }],
    ['DATABASE_URL', { DATABASE_URL: 'postgres://db' }],
    ['RULES_CHAT_ID', { RULES_CHAT_ID: '12345' }],
    ['TOURNAMENT_CHAT_ID', { TOURNAMENT_CHAT_ID: '12345' }],
    ['PANEL_URL', { PANEL_URL: undefined }],
    ['PANEL_URL', { PANEL_URL: 'dot.example' }],
    ['PANEL_OIDC_CLIENT_ID', { PANEL_OIDC_CLIENT_ID: undefined }],
    ['PANEL_OIDC_CLIENT_SECRET', { PANEL_OIDC_CLIENT_SECRET: '' }]
  ]
  for (const [name, overrides] of cases) {
    assert.match(failureOf(overrides), new RegExp(`\\b${name}:`), name)
  }
})

test('a boolean set to anything but true is false', () => {
  for (const value of ['false', 'False', '0', 'yes', 'TRUE']) {
    assert.equal(load({ TRAINING_PURGE_ENABLED: value }).database.purge.enabled, false, value)
  }
  assert.equal(load({ TRAINING_PURGE_ENABLED: 'true' }).database.purge.enabled, true)
})

test('training rows are kept a year unless TRAINING_RETENTION_DAYS says otherwise, a whole number of days from 1', () => {
  assert.equal(load({}).database.purge.retentionDays, 365)
  assert.equal(load({ TRAINING_RETENTION_DAYS: '14' }).database.purge.retentionDays, 14)
  for (const days of ['0', '-1', '1.5', 'a year']) assert.throws(() => load({ TRAINING_RETENTION_DAYS: days }), /TRAINING_RETENTION_DAYS/, days)
})

test('every invalid variable is reported at once', () => {
  const message = failureOf({ TEAM_CHAT_ID: undefined, PANEL_URL: undefined })
  assert.match(message, /TEAM_CHAT_ID:/)
  assert.match(message, /PANEL_URL:/)
})

test('the admin panel, where the team settings are set, needs its URL and both OIDC credentials', () => {
  const { panel } = load({ OWNER_TELEGRAM_ID: '7' })
  assert.equal(panel.url.origin, 'https://dot.example')
  assert.equal(panel.ownerTelegramId, '7')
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
