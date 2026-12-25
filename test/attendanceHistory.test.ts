import '#test/helpers/testEnv'
import { mock, test } from 'node:test'
import assert from 'node:assert/strict'
import { attendanceSummary } from '#training/domain/attendanceHistory'
import { attendanceYear, recordAttendance } from '#training/application/attendanceHistory'
import { attendanceHistory } from '#adapters/db/attendanceHistory'
import { sentPosts } from '#adapters/db/sentPosts'
import { type TrainingCalendar } from '#training/domain/calendar'
import { type TrainingOverride } from '#training/domain/overrides'
import { migratedDatabase } from '#test/helpers/database'
import { HOUR_MS, MINUTE_MS } from '#test/helpers/clock'
import { SUMMER_TRAINING, at } from '#test/fixtures/dates'
import { calendarOf, practices, testConfig } from '#test/fixtures/config'

const config = testConfig()
const { teamChat } = config.telegram
const TRAINING = SUMMER_TRAINING.at
const DAY_MS = 24 * HOUR_MS
const NEEDED = config.team.seasons.summer.minAttendance
const RECORDED_AT = new Date(TRAINING.getTime() + 3 * HOUR_MS)

const build = async ({ overrides = [], calendar = calendarOf(config, overrides) }: { overrides?: TrainingOverride[]; calendar?: TrainingCalendar } = {}) => {
  const database = await migratedDatabase()
  const posts = sentPosts(database)
  const history = attendanceHistory(database)
  const record = recordAttendance({ config, calendar, overrides: { all: () => overrides }, store: history })
  const rows = () => database.trainingAttendance.findMany({ orderBy: { trainingAt: 'asc' } })
  /** The announcement of `trainingAt`, with `thumbsUp` players reacting. */
  const announce = async (trainingAt: Date, thumbsUp: number, messageId = 10) => {
    await posts.recordSent(teamChat, { trainingAt, post: 'announcement', messageId, sentAt: new Date(trainingAt.getTime() - DAY_MS) })
    for (let player = 0; player < thumbsUp; player++) await posts.recordReaction(teamChat, { messageId, actor: `user:${player}`, thumbsUp: true })
  }
  return { database, posts, history, record, rows, announce }
}

test('a training is recorded once, 3h after its start, with the 👍 given until then, and kept after the purge', async () => {
  const { posts, record, rows, announce } = await build()
  await announce(TRAINING, NEEDED - 1)

  await record(new Date(RECORDED_AT.getTime() - MINUTE_MS))
  assert.deepEqual(await rows(), [])

  await posts.recordReaction(teamChat, { messageId: 10, actor: 'user:late', thumbsUp: true })
  await record(RECORDED_AT)
  await announce(TRAINING, NEEDED + 2, 11)
  await record(new Date(RECORDED_AT.getTime() + HOUR_MS))
  await posts.deleteTrainingsBefore(new Date(TRAINING.getTime() + DAY_MS))

  const [row, ...others] = await rows()
  assert.equal(others.length, 0)
  assert.deepEqual(row.trainingAt, TRAINING)
  assert.equal(row.thumbsUp, NEEDED)
  assert.equal(row.needed, NEEDED)
  assert.equal(row.season, 'summer')
  assert.equal(row.outcome, 'held')
})

test('low attendance is fewer 👍 than the players needed, whether or not the trainers got a cancellation notice', async () => {
  const sunday = at(2027, 6, 13, 19, 0)
  const { posts, record, rows, announce } = await build()
  await announce(TRAINING, NEEDED)
  await posts.recordSent(config.telegram.trainerChat, { trainingAt: TRAINING, post: 'cancellationNotice', messageId: 20, sentAt: new Date(TRAINING.getTime() - HOUR_MS) })
  await announce(sunday, NEEDED - 1, 11)

  await record(at(2027, 6, 14))

  assert.deepEqual((await rows()).map(({ trainingAt, outcome }) => [trainingAt, outcome]), [[TRAINING, 'held'], [sunday, 'lowAttendance']])
})

test('a training moved later is recorded 3h after its new start', async () => {
  const { record, rows, announce } = await build({ overrides: [{ trainingAt: TRAINING, cancelled: false, startsAt: new Date(TRAINING.getTime() + HOUR_MS) }] })
  await announce(TRAINING, NEEDED)

  await record(RECORDED_AT)
  assert.deepEqual(await rows(), [])

  await record(new Date(RECORDED_AT.getTime() + HOUR_MS))
  assert.equal((await rows()).length, 1)
})

test('a training an admin cancelled is recorded as cancelled, announced or not', async () => {
  const next = at(2027, 6, 13, 19, 0)
  const { record, rows, announce } = await build({ overrides: [{ trainingAt: TRAINING, cancelled: true }, { trainingAt: next, cancelled: true }] })
  await announce(TRAINING, 2)

  await record(at(2027, 6, 14))

  assert.deepEqual((await rows()).map(({ trainingAt, outcome }) => [trainingAt, outcome]), [[TRAINING, 'cancelled'], [next, 'cancelled']])
})

test('a restart that missed the training start still records it', async () => {
  const { record, rows, announce } = await build()
  await announce(TRAINING, 4)

  await record(new Date(TRAINING.getTime() + 3 * DAY_MS))

  assert.equal((await rows())[0].thumbsUp, 4)
})

test('a failed run records nothing and does not throw, and the next one catches up', async () => {
  const errors = mock.method(console, 'error', () => {})
  const { history, record, rows, announce } = await build()
  await announce(TRAINING, NEEDED)
  const failing = mock.method(history, 'unrecorded', async () => { throw new Error('database locked') })

  await record(RECORDED_AT)
  assert.deepEqual(await rows(), [])
  assert.ok(errors.mock.callCount() > 0)

  failing.mock.restore()
  await record(RECORDED_AT)
  assert.equal((await rows()).length, 1)
})

test('the weekdays of a summary come most attended first, whatever the order of the week', () => {
  const record = (trainingAt: Date, thumbsUp: number) => ({ trainingAt, season: 'summer' as const, location: 'Park', thumbsUp, needed: NEEDED, outcome: 'held' as const })
  // A Sunday, a Monday and a Wednesday
  const { byWeekday } = attendanceSummary([record(at(2027, 6, 13), 9), record(at(2027, 6, 14), 12), record(at(2027, 6, 16), 15)])

  assert.deepEqual(byWeekday.map(({ weekday, average }) => [weekday, average]), [[3, 15], [1, 12], [0, 9]])
})

test('a member was in when the newest announcement holds their 👍; cancelled trainings and purged 👍 do not count', async () => {
  const me = 'user:me'
  const [purged, resent, withdrawn, missed, cancelled, joined] = [2, 6, 9, 13, 16, 20].map(day => at(2027, 6, day, 19, 0))
  const { posts, history } = await build()
  const record = (trainingAt: Date) => ({ trainingAt, season: 'summer' as const, location: 'Park', thumbsUp: 9, needed: NEEDED, outcome: trainingAt === cancelled ? 'cancelled' as const : 'held' as const })
  await history.record([purged, resent, withdrawn, missed, cancelled, joined].map(record))
  const react = async (trainingAt: Date, messageId: number, ...reactions: Array<[actor: string, thumbsUp: boolean]>) => {
    await posts.recordSent(teamChat, { trainingAt, post: 'announcement', messageId, sentAt: new Date(trainingAt.getTime() - DAY_MS + messageId) })
    for (const [actor, thumbsUp] of reactions) await posts.recordReaction(teamChat, { messageId, actor, thumbsUp })
  }
  await react(purged, 1, [me, true])
  await react(resent, 2, [me, true])
  await react(resent, 3)
  await react(withdrawn, 4, [me, true], [me, false])
  await react(missed, 5, ['user:other', true])
  await react(cancelled, 6, [me, true])
  await react(joined, 7, [me, true])
  await posts.deleteTrainingsBefore(at(2027, 6, 3))

  const { records, mine } = await attendanceYear(history, teamChat)(2027, 'me')

  assert.deepEqual(records.map(record => record.joined), [null, false, false, false, true, true])
  // Sundays 6, 13 and 20 June, Wednesday 9
  assert.deepEqual(mine, { trainings: 4, joined: 1, byWeekday: [{ weekday: 0, trainings: 3, joined: 1 }, { weekday: 3, trainings: 1, joined: 0 }] })
})

test('a training is still recorded when the weekly schedule changed right after it', async () => {
  const { record, rows, announce } = await build({ calendar: calendarOf(testConfig({}, { summer: { practices: practices('1:18:00') } })) })
  await announce(TRAINING, NEEDED)

  await record(RECORDED_AT)

  assert.deepEqual((await rows()).map(({ trainingAt, season }) => [trainingAt, season]), [[TRAINING, 'summer']])
})
