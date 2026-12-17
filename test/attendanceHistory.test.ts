import './helpers/testEnv'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { archivedAttendance, attendanceSummary } from '#training/domain/attendanceHistory'
import { attendanceYear, recordAttendance } from '#training/application/attendanceHistory'
import { attendanceHistory } from '#adapters/db/attendanceHistory'
import { sentPosts } from '#adapters/db/sentPosts'
import { type AttendanceArchive } from '#training/ports'
import { type TrainingCalendar } from '#training/domain/calendar'
import { type TrainingOverride } from '#training/domain/overrides'
import { migratedDatabase } from './helpers/database'
import { HOUR_MS, MINUTE_MS } from './helpers/clock'
import { SUMMER_TRAINING, at } from './fixtures/dates'
import { calendarOf, testConfig } from './fixtures/config'

const config = testConfig()
const { teamChat } = config.telegram
const TRAINING = SUMMER_TRAINING.at
const DAY_MS = 24 * HOUR_MS
const calendar = calendarOf(config)
const NEEDED = config.team.seasons.summer.minAttendance
const RECORDED_AT = new Date(TRAINING.getTime() + 3 * HOUR_MS)

type Archive = Pick<AttendanceArchive, 'getAnnouncements'>

const emptyArchive: Archive = { getAnnouncements: async () => [] }

const build = async ({ archive = emptyArchive, overrides = [], calendar = calendarOf(config, overrides) }: { archive?: Archive; overrides?: TrainingOverride[]; calendar?: TrainingCalendar } = {}) => {
  const database = await migratedDatabase()
  const posts = sentPosts(database)
  const history = attendanceHistory(database)
  const record = recordAttendance({ config, calendar, overrides: { all: () => overrides }, store: history, archive })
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

test('an empty history is filled from the chats first, the same rows when run twice', async () => {
  const archive: Archive = {
    getAnnouncements: async () => [{ messageId: 2, sentAt: new Date(TRAINING.getTime() - DAY_MS), thumbsUp: NEEDED }, { messageId: 1, sentAt: at(2027, 6, 5, 19, 0), thumbsUp: NEEDED - 1 }]
  }
  const first = await build({ archive })
  await first.record(RECORDED_AT)
  const second = await build({ archive })
  await second.record(RECORDED_AT)
  await second.history.record(archivedAttendance(calendar, await archive.getAnnouncements(teamChat), RECORDED_AT))

  const strip = (rows: Awaited<ReturnType<typeof first.rows>>) => rows.map(({ trainingAt, thumbsUp, outcome }) => ({ trainingAt, thumbsUp, outcome }))
  assert.deepEqual(strip(await first.rows()), [
    { trainingAt: at(2027, 6, 6, 19, 0), thumbsUp: NEEDED - 1, outcome: 'lowAttendance' },
    { trainingAt: TRAINING, thumbsUp: NEEDED, outcome: 'held' }
  ])
  assert.deepEqual(strip(await second.rows()), strip(await first.rows()))
})

test('a failed chat read records nothing, and the next run imports', async () => {
  let down = true
  const archive: Archive = {
    getAnnouncements: async () => { if (down) throw new Error('MTProto down'); return [{ messageId: 1, sentAt: new Date(TRAINING.getTime() - DAY_MS), thumbsUp: 6 }] }
  }
  const { record, rows, announce } = await build({ archive })
  await announce(at(2027, 6, 13, 19, 0), 1)

  await record(at(2027, 6, 14))
  assert.deepEqual(await rows(), [])

  down = false
  await record(at(2027, 6, 14))
  assert.equal((await rows()).length, 2)
})

test('an old announcement is the practice of the day after it; on a day without one, its time + 24h', () => {
  const sunday = at(2027, 6, 13, 19, 0)
  const records = archivedAttendance(calendar, [
    // Re-sent by hand after the scheduled one: it wins, and still maps to the practice
    { messageId: 4, sentAt: at(2027, 6, 12, 21, 0), thumbsUp: 5 },
    { messageId: 3, sentAt: at(2027, 6, 12, 19, 0), thumbsUp: 1 },
    // A Thursday post: Friday has no practice
    { messageId: 2, sentAt: at(2027, 6, 10, 18, 0), thumbsUp: 3 },
    // Not started yet
    { messageId: 1, sentAt: at(2027, 6, 15, 19, 30), thumbsUp: 9 }
  ], at(2027, 6, 14))

  assert.deepEqual(records.map(({ trainingAt, thumbsUp }) => [trainingAt, thumbsUp]), [[sunday, 5], [at(2027, 6, 11, 18, 0), 3]])
  assert.equal(records[0].needed, NEEDED)
})

test('an old announcement of an extra training is recorded with its own place', () => {
  const extra = { trainingAt: at(2027, 6, 11, 10, 15), location: { name: 'Beach' } }

  const [record] = archivedAttendance(calendarOf(config, [], [extra]), [{ messageId: 1, sentAt: at(2027, 6, 10, 10, 15), thumbsUp: 5 }], at(2027, 6, 14))

  assert.deepEqual([record.trainingAt, record.location], [extra.trainingAt, 'Beach'])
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
  const { record, rows, announce } = await build({ calendar: calendarOf(testConfig({ SUMMER_PRACTICE_DAYS: '1:18:00' })) })
  await announce(TRAINING, NEEDED)

  await record(RECORDED_AT)

  assert.deepEqual((await rows()).map(({ trainingAt, season }) => [trainingAt, season]), [[TRAINING, 'summer']])
})
