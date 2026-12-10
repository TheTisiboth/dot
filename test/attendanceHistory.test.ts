import './helpers/testEnv'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { archivedAttendance } from '#training/domain/attendanceHistory'
import { recordAttendance } from '#training/application/attendanceHistory'
import { attendanceHistory } from '#adapters/db/attendanceHistory'
import { sentPosts } from '#adapters/db/sentPosts'
import { type AttendanceArchive } from '#training/ports'
import { type TrainingOverride } from '#training/domain/overrides'
import { migratedDatabase } from './helpers/database'
import { HOUR_MS, MINUTE_MS } from './helpers/clock'
import { SUMMER_TRAINING, at } from './fixtures/dates'
import { calendarOf, testConfig } from './fixtures/config'

const config = testConfig()
const { teamChat, trainerChat } = config.telegram
const TRAINING = SUMMER_TRAINING.at
const DAY_MS = 24 * HOUR_MS
const calendar = calendarOf(config)
const NEEDED = config.team.seasons.summer.minAttendance

const emptyArchive: AttendanceArchive = { getAnnouncements: async () => [], getCancellationNotices: async () => [] }

const build = async ({ archive = emptyArchive, overrides = [] }: { archive?: AttendanceArchive; overrides?: TrainingOverride[] } = {}) => {
  const database = await migratedDatabase()
  const posts = sentPosts(database)
  const history = attendanceHistory(database)
  const record = recordAttendance({ config, calendar: calendarOf(config, overrides), overrides: { all: () => overrides }, store: history, archive })
  const rows = () => database.trainingAttendance.findMany({ orderBy: { trainingAt: 'asc' } })
  /** The announcement of `trainingAt`, with `thumbsUp` players reacting. */
  const announce = async (trainingAt: Date, thumbsUp: number, messageId = 10) => {
    await posts.recordSent(teamChat, { trainingAt, post: 'announcement', messageId, sentAt: new Date(trainingAt.getTime() - DAY_MS) })
    for (let player = 0; player < thumbsUp; player++) await posts.recordReaction(teamChat, { messageId, actor: `user:${player}`, thumbsUp: true })
  }
  return { database, posts, history, record, rows, announce }
}

test('a training started is recorded once, with its 👍 and the players it needed, and kept after the purge', async () => {
  const { posts, record, rows, announce } = await build()
  await announce(TRAINING, 3)

  await record(new Date(TRAINING.getTime() - MINUTE_MS))
  assert.deepEqual(await rows(), [])

  await record(TRAINING)
  await announce(TRAINING, 5, 11)
  await record(new Date(TRAINING.getTime() + HOUR_MS))
  await posts.deleteTrainingsBefore(new Date(TRAINING.getTime() + DAY_MS))

  const [row, ...others] = await rows()
  assert.equal(others.length, 0)
  assert.deepEqual(row.trainingAt, TRAINING)
  assert.equal(row.thumbsUp, 3)
  assert.equal(row.needed, NEEDED)
  assert.equal(row.season, 'summer')
  assert.equal(row.outcome, 'held')
})

test('a training the trainers got a cancellation notice for is recorded as low attendance', async () => {
  const { posts, record, rows, announce } = await build()
  await announce(TRAINING, 1)
  await posts.recordSent(trainerChat, { trainingAt: TRAINING, post: 'cancellationNotice', messageId: 20, sentAt: new Date(TRAINING.getTime() - HOUR_MS) })

  await record(TRAINING)

  assert.equal((await rows())[0].outcome, 'lowAttendance')
})

test('a training an admin cancelled is recorded as cancelled, announced or not', async () => {
  const next = at(2027, 6, 13, 19, 0)
  const { record, rows, announce } = await build({ overrides: [{ trainingAt: TRAINING, cancelled: true }, { trainingAt: next, cancelled: true }] })
  await announce(TRAINING, 2)

  await record(next)

  assert.deepEqual((await rows()).map(({ trainingAt, outcome }) => [trainingAt, outcome]), [[TRAINING, 'cancelled'], [next, 'cancelled']])
})

test('a restart that missed the training start still records it', async () => {
  const { record, rows, announce } = await build()
  await announce(TRAINING, 4)

  await record(new Date(TRAINING.getTime() + 3 * DAY_MS))

  assert.equal((await rows())[0].thumbsUp, 4)
})

test('an empty history is filled from the chats first, the same rows when run twice', async () => {
  const archive: AttendanceArchive = {
    getAnnouncements: async () => [{ sentAt: new Date(TRAINING.getTime() - DAY_MS), thumbsUp: 8 }, { sentAt: at(2027, 6, 5, 19, 0), thumbsUp: 2 }],
    getCancellationNotices: async () => [at(2027, 6, 6, 18, 0)]
  }
  const first = await build({ archive })
  await first.record(TRAINING)
  const second = await build({ archive })
  await second.record(TRAINING)
  await second.history.record(archivedAttendance(calendar, await archive.getAnnouncements(teamChat), await archive.getCancellationNotices(trainerChat), TRAINING))

  const strip = (rows: Awaited<ReturnType<typeof first.rows>>) => rows.map(({ trainingAt, thumbsUp, outcome }) => ({ trainingAt, thumbsUp, outcome }))
  assert.deepEqual(strip(await first.rows()), [
    { trainingAt: at(2027, 6, 6, 19, 0), thumbsUp: 2, outcome: 'lowAttendance' },
    { trainingAt: TRAINING, thumbsUp: 8, outcome: 'held' }
  ])
  assert.deepEqual(strip(await second.rows()), strip(await first.rows()))
})

test('a failed chat read records nothing, and the next run imports', async () => {
  let down = true
  const archive: AttendanceArchive = {
    getAnnouncements: async () => { if (down) throw new Error('MTProto down'); return [{ sentAt: new Date(TRAINING.getTime() - DAY_MS), thumbsUp: 6 }] },
    getCancellationNotices: async () => []
  }
  const { record, rows, announce } = await build({ archive })
  await announce(at(2027, 6, 13, 19, 0), 1)

  await record(at(2027, 6, 13, 19, 0))
  assert.deepEqual(await rows(), [])

  down = false
  await record(at(2027, 6, 13, 19, 0))
  assert.equal((await rows()).length, 2)
})

test('an old announcement is the practice of the day after it; on a day without one, its time + 24h', () => {
  const sunday = at(2027, 6, 13, 19, 0)
  const records = archivedAttendance(calendar, [
    // Re-sent by hand after the scheduled one: it wins, and still maps to the practice
    { sentAt: at(2027, 6, 12, 21, 0), thumbsUp: 5 },
    { sentAt: at(2027, 6, 12, 19, 0), thumbsUp: 1 },
    // A Thursday post: Friday has no practice
    { sentAt: at(2027, 6, 10, 18, 0), thumbsUp: 3 },
    // Not started yet
    { sentAt: at(2027, 6, 15, 19, 30), thumbsUp: 9 }
  ], [], at(2027, 6, 14))

  assert.deepEqual(records.map(({ trainingAt, thumbsUp }) => [trainingAt, thumbsUp]), [[sunday, 5], [at(2027, 6, 11, 18, 0), 3]])
  assert.equal(records[0].needed, NEEDED)
})
