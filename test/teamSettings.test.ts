import './helpers/testEnv'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { teamSettings } from '#adapters/db/teamSettings'
import { migratedDatabase } from './helpers/database'
import { testConfig } from './fixtures/config'
import { trainingCalendar } from '#training/domain/calendar'
import { SUMMER_TRAINING } from './fixtures/dates'

const ENV = testConfig({ WINTER_LOCATION: '[Hall](https://maps.example/hall)' }).team
const withSummerMinimum = (minAttendance: number) => ({ ...ENV, seasons: { ...ENV.seasons, summer: { ...ENV.seasons.summer, minAttendance } } })

test('an empty database is seeded with the env values; once stored, they win over the env', async () => {
  const database = await migratedDatabase()
  const first = teamSettings(database)
  await first.load(ENV)
  assert.deepEqual(first.current(), ENV)

  const restarted = teamSettings(database)
  await restarted.load(withSummerMinimum(3))
  assert.deepEqual(restarted.current(), ENV)
})

test('a saved change is served at once, and read back after a restart', async () => {
  const database = await migratedDatabase()
  const store = teamSettings(database)
  await store.load(ENV)
  const calendar = trainingCalendar(store.current, () => [], () => [])

  await store.save(withSummerMinimum(3))

  assert.equal(store.current().seasons.summer.minAttendance, 3)
  assert.equal(calendar.nextTraining(SUMMER_TRAINING.at).minAttendance, 3)
  const restarted = teamSettings(database)
  await restarted.load(ENV)
  assert.deepEqual(restarted.current(), withSummerMinimum(3))
})

test('an invalid change is refused and changes nothing', async () => {
  const database = await migratedDatabase()
  const store = teamSettings(database)
  await store.load(ENV)

  await assert.rejects(store.save({ ...ENV, attendance: { reminderHoursBefore: 1, cancelHoursBefore: 2 } }), /cancelHoursBefore/)

  assert.deepEqual(store.current(), ENV)
  const restarted = teamSettings(database)
  await restarted.load(withSummerMinimum(3))
  assert.deepEqual(restarted.current(), ENV)
})

test('an invalid stored row fails the load with a message naming the setting', async () => {
  const database = await migratedDatabase()
  await teamSettings(database).load(ENV)
  await database.seasonSetting.update({ where: { season: 'winter' }, data: { minAttendance: 0, practices: [] } })

  await assert.rejects(teamSettings(database).load(ENV), (error: Error) =>
    error.message.includes('seasons.winter.minAttendance') && error.message.includes('seasons.winter.practices'))
})

test('settings are not served before they are loaded', async () => {
  const store = teamSettings(await migratedDatabase())
  assert.throws(() => store.current(), /before they were loaded/)
})
