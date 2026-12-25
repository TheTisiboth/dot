import './helpers/testEnv'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { teamSettings } from '#adapters/db/teamSettings'
import { type TeamSettings, DEFAULT_TEAM_SETTINGS, teamSettingsSchema } from '#config/teamSettings'
import { migratedDatabase } from './helpers/database'
import { testConfig } from './fixtures/config'
import { trainingCalendar } from '#training/domain/calendar'
import { SUMMER_TRAINING } from './fixtures/dates'

const SEED = testConfig({}, { winter: { location: { name: 'Hall', url: 'https://maps.example/hall' } } }).team
const withSummerMinimum = (minAttendance: number) => ({ ...SEED, seasons: { ...SEED.seasons, summer: { ...SEED.seasons.summer, minAttendance } } })

test('an empty database is seeded with the given settings; once stored, they win over any seed', async () => {
  const database = await migratedDatabase()
  const first = teamSettings(database)
  await first.load(SEED)
  assert.deepEqual(first.current(), SEED)

  const restarted = teamSettings(database)
  await restarted.load(withSummerMinimum(3))
  assert.deepEqual(restarted.current(), SEED)
})

test('a saved change is served at once, and read back after a restart', async () => {
  const database = await migratedDatabase()
  const store = teamSettings(database)
  await store.load(SEED)
  const calendar = trainingCalendar(store.current, () => [], () => [])

  const saved = { ...withSummerMinimum(3), trainingBreak: { from: '2026-12-24', to: '2027-01-04' }, tactics: { postsEnabled: false } }
  await store.save(saved)

  assert.equal(store.current().seasons.summer.minAttendance, 3)
  assert.equal(calendar.nextTraining(SUMMER_TRAINING.at).minAttendance, 3)
  const restarted = teamSettings(database)
  await restarted.load(SEED)
  assert.deepEqual(restarted.current(), saved)
})

test('an invalid change is refused and changes nothing', async () => {
  const database = await migratedDatabase()
  const store = teamSettings(database)
  await store.load(SEED)

  await assert.rejects(store.save({ ...SEED, attendance: { ...SEED.attendance, reminderHoursBefore: 1, cancelHoursBefore: 2 } }), /cancelHoursBefore/)

  assert.deepEqual(store.current(), SEED)
  const restarted = teamSettings(database)
  await restarted.load(withSummerMinimum(3))
  assert.deepEqual(restarted.current(), SEED)
})

test('an invalid stored row fails the load with a message naming the setting', async () => {
  const database = await migratedDatabase()
  await teamSettings(database).load(SEED)
  await database.seasonSetting.update({ where: { season: 'winter' }, data: { minAttendance: 0, practices: [] } })

  await assert.rejects(teamSettings(database).load(SEED), (error: Error) =>
    error.message.includes('seasons.winter.minAttendance') && error.message.includes('seasons.winter.practices'))
})

test('settings are not served before they are loaded', async () => {
  const store = teamSettings(await migratedDatabase())
  assert.throws(() => store.current(), /before they were loaded/)
})

const withWinter = (season: Partial<TeamSettings['seasons']['winter']>): TeamSettings => ({ ...SEED, seasons: { ...SEED.seasons, winter: { ...SEED.seasons.winter, ...season } } })

test('a season the calendar cannot hold is refused, naming the setting at fault', () => {
  const cases: Array<[string, TeamSettings]> = [
    ['seasons.winter.startDate', withWinter({ startDate: { month: 2, day: 29 } })],
    ['seasons.winter.startDate', withWinter({ startDate: { month: 4, day: 31 } })],
    ['seasons.summer.startDate', withWinter({ startDate: SEED.seasons.summer.startDate })],
    ['seasons.winter.practices', withWinter({ practices: [] })],
    ['seasons.winter.practices', withWinter({ practices: [{ day: 0, time: { hour: 18, minute: 0 } }, { day: 0, time: { hour: 19, minute: 0 } }] })],
    ['seasons.winter.practices.0.time.hour', withWinter({ practices: [{ day: 2, time: { hour: 24, minute: 0 } }] })],
    ['seasons.winter.location.name', withWinter({ location: { name: '  ' } })],
    ['seasons.winter.location.url', withWinter({ location: { name: 'Hall', url: 'not a url' } })],
    ['seasons.winter.location.url', withWinter({ location: { name: 'Hall', url: 'javascript:alert(1)' } })],
    ['seasons.winter.minAttendance', withWinter({ minAttendance: 0 })],
    ['seasons.winter.throwingMinutesBefore', withWinter({ throwingMinutesBefore: -5 })],
    ['trainingBreak.from', { ...SEED, trainingBreak: { from: '', to: '2027-01-04' } }],
    ['trainingBreak.to', { ...SEED, trainingBreak: { from: '2026-12-24', to: '2026-12-23' } }],
    ['trainingBreak.to', { ...SEED, trainingBreak: { from: '2026-12-24', to: '9999-01-01' } }]
  ]
  for (const [path, settings] of cases) {
    const result = teamSettingsSchema.safeParse(settings)
    assert.ok(!result.success && result.error.issues.some(issue => issue.path.join('.') === path), path)
  }
})

test('the built-in settings an empty database starts with are valid', () => {
  assert.ok(teamSettingsSchema.safeParse(DEFAULT_TEAM_SETTINGS).success)
})
