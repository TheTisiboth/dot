import './helpers/testEnv'
import { test, afterEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import { publicCommands } from '#adapters/commands/public'
import { overrideCommands } from '#adapters/commands/overrides'
import { routeCommands } from '#adapters/commands/registry'
import { statusCommand } from '#adapters/commands/status'
import { attendanceHistory } from '#adapters/db/attendanceHistory'
import { type Database } from '#adapters/db/database'
import { extraTrainings as extraRows } from '#adapters/db/extraTrainings'
import { sentPosts } from '#adapters/db/sentPosts'
import { trainingOverrides as overrideRows } from '#adapters/db/trainingOverrides'
import { startSchedule } from '#adapters/scheduler/schedule'
import { senderFor } from '#adapters/telegram/sender'
import { announcer } from '#training/application/announcer'
import { recordAttendance } from '#training/application/attendanceHistory'
import { extraTrainings } from '#training/application/extraTrainings'
import { trainingOverrides } from '#training/application/overrides'
import { trainingState, trainingStatus, trainingsAhead } from '#training/application/status'
import { trainingCalendar } from '#training/domain/calendar'
import { CHANGE_NOTICE_SIGNATURE, isKeyRequest } from '#training/domain/markers'
import { EMOJIS } from '#shared/emojis'
import { makeFakeBot } from './fakes/bot'
import { makeFakeRulesQuiz } from './fakes/rulesQuiz'
import { attendanceMonitor, templateMessages } from './attendanceMonitor'
import { testConfig } from './fixtures/config'
import { at } from './fixtures/dates'
import { HOUR_MS, MINUTE_MS, advance, startAt } from './helpers/clock'
import { migratedDatabase } from './helpers/database'

const config = testConfig()
const { teamChat } = config.telegram
const ADMIN = { chatId: Number(config.telegram.adminChatId) }
const PLAYER = { chatId: 555 }
// A Friday, between the Wednesday 19:30 and the Sunday 19:00 practices
const EXTRA = { trainingAt: at(2027, 6, 11, 10, 15), location: { name: 'Beach', url: 'https://maps.example/beach' } }
const BEFORE_ANNOUNCEMENT = new Date(at(2027, 6, 10, 10, 15).getTime() - MINUTE_MS)

/** The bot over `database`, started: building it again plays a restart. */
const startBot = async (database: Database) => {
  const bot = makeFakeBot()
  const messenger = senderFor(bot.api)
  const posts = sentPosts(database)
  const overrideStore = overrideRows(database)
  const extraStore = extraRows(database)
  await overrideStore.load()
  await extraStore.load()
  const settings = () => config.team
  const calendar = trainingCalendar(settings, overrideStore.all, extraStore.all)
  const messages = templateMessages(config)
  const attendance = attendanceMonitor({ config, api: bot.api, calendar, messages, history: posts, store: posts })
  const overrides = trainingOverrides({ config, calendar, store: overrideStore, attendance, messenger })
  const history = attendanceHistory(database)
  const rulesQuiz = makeFakeRulesQuiz()
  const trainingAnnouncer = announcer({ config, settings, messages, attendance, messenger, store: posts })
  const schedule = startSchedule({
    config, calendar, announcer: trainingAnnouncer, attendance, rulesQuiz, messenger,
    purgeTrainings: async () => {}, recordAttendance: async () => {}, remindOfDeadlines: async () => {}, syncCalendar: async () => {}
  })
  const extras = extraTrainings({ calendar, store: extraStore, practiceTimesChanged: schedule.practiceTimesChanged })
  const status = trainingStatus(calendar, attendance)
  routeCommands(bot, [
    ...publicCommands({ teamChat, calendar, attendance }),
    ...overrideCommands({ calendar, overrides }),
    statusCommand({ config, settings, status, rulesQuiz, nextTraining: { mode: () => 'outdoor' }, dependencies: async () => ({}), startedAt: new Date(), version: '9.9.9' })
  ], config.telegram.adminChatId, messenger)
  const toTeam = () => bot.sentTo(teamChat.chatId)
  return {
    bot, calendar, attendance, overrides, extras, history, toTeam,
    /** The panel's Add, then Announce. */
    addAnnounced: async () => {
      const added = await extras.add(EXTRA, new Date())
      assert.ok('training' in added)
      await trainingAnnouncer.announceOnce(added.training, new Date())
    },
    record: recordAttendance({ config, calendar, overrides: overrideStore, store: history, archive: { getAnnouncements: async () => [] } }),
    stateOf: trainingState(calendar),
    listed: () => trainingsAhead(calendar)(new Date(), 1).map(({ startsAt }) => startsAt),
    announcements: () => toTeam().filter(({ text, options }) => text.includes(EMOJIS.THUMBS_UP) && !isKeyRequest(text) && !options.reply_to_message_id),
    notices: () => toTeam().filter(({ text }) => text.includes(CHANGE_NOTICE_SIGNATURE)),
    lastReply: (chat: { chatId: number }) => bot.sentTo(chat.chatId).at(-1)?.text ?? '',
    stop: async () => { attendance.stop(); await schedule.stop() }
  }
}

afterEach(() => { mock.timers.reset() })

test('a training added at an unusual time is announced 24h before, with that time and its place', async () => {
  startAt(BEFORE_ANNOUNCEMENT)
  const { extras, announcements, toTeam, stop } = await startBot(await migratedDatabase())

  await extras.add(EXTRA, new Date())
  assert.equal(announcements().length, 0)
  await advance(MINUTE_MS)

  const [announcement, ...others] = announcements()
  assert.equal(others.length, 0)
  assert.ok(announcement.text.includes('10:15'))
  assert.ok(announcement.text.includes('Beach'))
  assert.ok(toTeam().some(({ text }) => isKeyRequest(text)))
  await stop()
})

test('a restart after adding it loses nothing: still listed, announced, then checked', async () => {
  startAt(BEFORE_ANNOUNCEMENT)
  const database = await migratedDatabase()
  const first = await startBot(database)
  await first.extras.add(EXTRA, new Date())
  await first.stop()

  const second = await startBot(database)
  assert.deepEqual(second.listed(), [EXTRA.trainingAt, at(2027, 6, 13, 19, 0), at(2027, 6, 16, 19, 30)])
  assert.deepEqual(second.calendar.nextTraining(new Date()).location, EXTRA.location)
  await advance(MINUTE_MS)
  assert.equal(second.announcements().length, 1)
  await second.stop()

  const third = await startBot(database)
  await advance(21 * HOUR_MS)
  const [reminder, ...others] = third.toTeam()
  assert.equal(others.length, 0)
  assert.equal(reminder.options.reply_to_message_id, second.announcements()[0].messageId)
  await third.stop()
})

test('added less than 24h before, it is listed but not announced on its own', async () => {
  startAt(new Date(BEFORE_ANNOUNCEMENT.getTime() + 2 * MINUTE_MS))
  const { extras, listed, announcements, stop } = await startBot(await migratedDatabase())

  await extras.add(EXTRA, new Date())
  await advance(23 * HOUR_MS)

  assert.deepEqual(listed()[0], EXTRA.trainingAt)
  assert.equal(announcements().length, 0)
  await stop()
})

test('announced from the panel, it is not announced again 24h before', async () => {
  startAt(BEFORE_ANNOUNCEMENT)
  const { addAnnounced, announcements, stop } = await startBot(await migratedDatabase())

  await addAnnounced()
  assert.equal(announcements().length, 1)
  await advance(2 * MINUTE_MS)

  assert.equal(announcements().length, 1)
  await stop()
})

test('announced months ahead, past every weekly training the page lists, a restart keeps its checks', async () => {
  startAt(at(2026, 9, 1, 12, 0))
  const database = await migratedDatabase()
  const first = await startBot(database)
  await first.addAnnounced()
  await first.stop()

  const second = await startBot(database)
  await advance(MINUTE_MS)

  const training = second.calendar.trainingOn(EXTRA.trainingAt)
  assert.ok(training)
  assert.deepEqual(second.attendance.checksOf(training).attendanceReminder, { state: 'armed', at: at(2027, 6, 11, 7, 15) })
  assert.deepEqual((await second.attendance.announcedAhead(new Date())).map(({ scheduledAt }) => scheduledAt), [EXTRA.trainingAt])
  await second.stop()
})

test('as the next training, /training and /status show it', async () => {
  startAt(BEFORE_ANNOUNCEMENT)
  const { extras, bot, lastReply, stop } = await startBot(await migratedDatabase())
  await extras.add(EXTRA, new Date())

  await bot.command('/training', PLAYER)
  await bot.command('/status', ADMIN)

  for (const reply of [lastReply(PLAYER), lastReply(ADMIN)]) {
    assert.ok(reply.includes('10:15'))
    assert.ok(reply.includes('Beach'))
  }
  assert.ok(lastReply(ADMIN).includes('extra'))
  await stop()
})

test('it is moved, cancelled and undone like any other, the team told once announced; undo brings it back as it was added', async () => {
  startAt(BEFORE_ANNOUNCEMENT)
  const { extras, overrides, calendar, stateOf, attendance, bot, notices, stop } = await startBot(await migratedDatabase())
  const current = () => { const training = calendar.trainingOn(EXTRA.trainingAt); assert.ok(training); return training }
  await extras.add(EXTRA, new Date())
  await advance(MINUTE_MS)

  await bot.command('/move 2027-06-11 11:30 Gym', ADMIN)
  assert.equal(stateOf(current()), 'moved')
  assert.deepEqual([current().startsAt, current().location.name], [at(2027, 6, 11, 11, 30), 'Gym'])
  assert.deepEqual(attendance.checksOf(current()).attendanceReminder, { state: 'armed', at: at(2027, 6, 11, 8, 30) })

  await overrides.cancel(EXTRA.trainingAt, new Date())
  assert.equal(stateOf(current()), 'cancelled')

  await overrides.undo(EXTRA.trainingAt, new Date())
  assert.equal(stateOf(current()), 'extra')
  assert.deepEqual([current().startsAt, current().location], [EXTRA.trainingAt, EXTRA.location])
  assert.equal(notices().length, 3)
  await stop()
})

test('once over, its attendance is recorded with its own place, and the purge deletes its row, not a later one', async () => {
  startAt(BEFORE_ANNOUNCEMENT)
  const database = await migratedDatabase()
  const { extras, announcements, record, history, stop } = await startBot(database)
  const later = { ...EXTRA, trainingAt: at(2027, 6, 18, 10, 15) }
  await extras.add(EXTRA, new Date())
  await extras.add(later, new Date())
  await advance(MINUTE_MS)
  await sentPosts(database).recordReaction(teamChat, { messageId: announcements()[0].messageId, actor: 'user:1', thumbsUp: true })

  await record(new Date(EXTRA.trainingAt.getTime() + 3 * HOUR_MS))
  await sentPosts(database).deleteTrainingsBefore(at(2027, 6, 12))

  const [attended] = await history.all()
  assert.deepEqual([attended.trainingAt, attended.location, attended.thumbsUp], [EXTRA.trainingAt, 'Beach', 1])
  const restarted = extraRows(database)
  await restarted.load()
  assert.deepEqual(restarted.all(), [later])
  await stop()
})
