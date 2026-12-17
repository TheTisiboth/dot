import './helpers/testEnv'
import { afterEach, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import { attendanceBackfillCommand } from '#adapters/commands/training'
import { routeCommands } from '#adapters/commands/registry'
import { attendanceHistory } from '#adapters/db/attendanceHistory'
import { sentPosts } from '#adapters/db/sentPosts'
import { senderFor } from '#adapters/telegram/sender'
import { attendanceYear } from '#training/application/attendanceHistory'
import { READ_INTERVAL_MS, attendanceBackfill } from '#training/application/backfillAttendance'
import { makeFakeBot } from './fakes/bot'
import { testConfig } from './fixtures/config'
import { at } from './fixtures/dates'
import { HOUR_MS, advance, startAt } from './helpers/clock'
import { migratedDatabase } from './helpers/database'

afterEach(() => { mock.timers.reset() })

const { teamChat } = testConfig().telegram
const ADMIN = { chatId: -200 }
const COMMAND = '/attendance_backfill'
const NOW = at(2027, 6, 25)
const RETENTION_DAYS = 20
const ME = 'user:me'
const OTHER = 'user:other'

const training = (day: number) => at(2027, 6, day, 19, 0)

/** Trainings recorded on these days of June, and the team chat: the actors who gave 👍 to each day's announcement; message n announces day n. */
const build = async (days: number[], chat: Record<number, string[]>, { cancelled = [] }: { cancelled?: number[] } = {}) => {
  mock.method(console, 'log', () => {})
  mock.method(console, 'error', () => {})
  const database = await migratedDatabase()
  const history = attendanceHistory(database)
  const posts = sentPosts(database)
  await history.record(days.map(day => ({ trainingAt: training(day), season: 'summer', location: 'Park', thumbsUp: 1, needed: 8, outcome: cancelled.includes(day) ? 'cancelled' : 'held' })))

  const unreadable = new Set<number>()
  const readAt: Array<[messageId: number, at: number]> = []
  const archive = {
    getAnnouncements: async () => Object.entries(chat).reverse().map(([day, actors]) => ({ messageId: Number(day), sentAt: new Date(training(Number(day)).getTime() - 24 * HOUR_MS), thumbsUp: actors.length })),
    getThumbsUpActors: async (_chat: unknown, messageId: number) => {
      readAt.push([messageId, Date.now()])
      return unreadable.has(messageId) ? [] : chat[messageId]
    }
  }
  const bot = makeFakeBot()
  routeCommands(bot, [attendanceBackfillCommand(attendanceBackfill({ teamChat, retentionDays: RETENTION_DAYS, attendance: history, posts, archive }))], String(ADMIN.chatId), senderFor(bot.api))

  /** Types the command and lets time pass until it ends; resolves to its last reply. */
  const run = async (chat = ADMIN) => {
    startAt(NOW)
    let running = true
    const done = bot.command(COMMAND, chat).finally(() => { running = false })
    while (running) await advance(READ_INTERVAL_MS)
    await done
    mock.timers.reset()
    return bot.sent.at(-1)?.text ?? ''
  }
  /** Whether I was in, per day. */
  const mine = async () => Object.fromEntries((await attendanceYear(history, teamChat)(2027, 'me')).records.map(({ trainingAt, joined }) => [trainingAt.getDate(), joined]))
  return { posts, history, unreadable, readAt, run, mine }
}

test('past trainings get who was in from the team chat, spaced out; one without an announcement left stays without data', async () => {
  const { history, readAt, run, mine } = await build([9, 13, 16, 20], { 9: [ME, OTHER], 13: [OTHER], 20: [] })
  const before = await history.all()

  const reply = await run()

  assert.deepEqual(await mine(), { 9: true, 13: false, 16: null, 20: false })
  assert.equal(readAt.length, 3)
  readAt.map(([, time]) => time).reduce((previous, time) => { assert.ok(time - previous >= READ_INTERVAL_MS); return time })
  assert.match(reply, /3 of 4/)
  assert.deepEqual(await history.all(), before)
})

test('trainings whose 👍 are stored, cancelled ones and those past the retention are not read', async () => {
  const { posts, readAt, run, mine } = await build([2, 9, 13, 16], { 2: [ME], 9: [ME], 13: [ME], 16: [ME] }, { cancelled: [13] })
  await posts.recordSent(teamChat, { trainingAt: training(9), post: 'announcement', messageId: 9, sentAt: training(8) })

  await run()

  assert.deepEqual(readAt.map(([messageId]) => messageId), [16])
  assert.deepEqual(await mine(), { 2: null, 9: false, 13: null, 16: true })
})

test('a list shorter than the 👍 count stores nothing and does not stop the others; the next run tries only that one', async () => {
  const { unreadable, readAt, run, mine } = await build([9, 13], { 9: [ME], 13: [ME] })
  unreadable.add(9)

  assert.match(await run(), /1 of 2[\s\S]*Failed: 1/)
  assert.deepEqual(await mine(), { 9: null, 13: true })

  unreadable.clear()
  readAt.length = 0
  await run()
  assert.deepEqual(readAt.map(([messageId]) => messageId), [9])
  assert.deepEqual(await mine(), { 9: true, 13: true })

  await run()
  assert.equal(readAt.length, 1)
})

test('a 👍 withdrawn after the backfill counts no more', async () => {
  const { posts, run, mine } = await build([9], { 9: [ME] })
  await run()

  await posts.recordReaction(teamChat, { messageId: 9, actor: ME, thumbsUp: false })

  assert.deepEqual(await mine(), { 9: false })
})

test('outside the admin chat, nothing is read', async () => {
  const { readAt, run } = await build([9], { 9: [ME] })
  await run({ chatId: 555 })
  assert.deepEqual(readAt, [])
})
