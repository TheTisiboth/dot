import './helpers/testEnv'
import { test, afterEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import { trainingOverrides } from '#training/application/overrides'
import { trainingOverrides as overrideRows } from '#adapters/db/trainingOverrides'
import { sentPosts } from '#adapters/db/sentPosts'
import { overrideCommands, parseMove } from '#adapters/commands/overrides'
import { publicCommands } from '#adapters/commands/public'
import { routeCommands } from '#adapters/commands/registry'
import { senderFor } from '#adapters/telegram/sender'
import { type OverrideStore } from '#training/ports'
import { CHANGE_NOTICE_SIGNATURE } from '#training/domain/markers'
import { EMOJIS } from '#shared/emojis'
import { makeFakeBot } from './fakes/bot'
import { TRAINING_POST_ID, makeFakeOverrideStore, makeFakeTrainingHistory, makeFakeTrainingStore } from './fakes/trainingHistory'
import { migratedDatabase } from './helpers/database'
import { HOUR_MS, MINUTE_MS, advance, startAt } from './helpers/clock'
import { SUMMER_TRAINING, at, beforeTraining } from './fixtures/dates'
import { testConfig } from './fixtures/config'
import { trainingCalendar } from '#training/domain/calendar'
import { attendanceMonitor, templateMessages } from './attendanceMonitor'

const config = testConfig()
const TEAM_CHAT = config.telegram.teamChat.chatId
const ADMIN = { chatId: Number(config.telegram.adminChatId) }
const PLAYER = { chatId: 555 }
const TRAINING = SUMMER_TRAINING.at
// The Sunday practice after it
const NEXT_TRAINING = at(2027, 6, 13, 19, 0)

const build = ({ store = makeFakeOverrideStore(), posts = makeFakeTrainingStore(), announced = true, failingChat }: { store?: OverrideStore; posts?: ReturnType<typeof makeFakeTrainingStore>; announced?: boolean; failingChat?: string } = {}) => {
  const bot = makeFakeBot({ failingChat })
  const calendar = trainingCalendar(() => config.team, store.all, () => [])
  const messages = templateMessages(config)
  const history = makeFakeTrainingHistory({ postId: announced ? TRAINING_POST_ID : undefined })
  const attendance = attendanceMonitor({ config, api: bot.api, calendar, messages, history, store: posts })
  const overrides = trainingOverrides({ config, calendar, store, attendance, messenger: senderFor(bot.api) })
  routeCommands(bot, [
    ...publicCommands({ teamChat: config.telegram.teamChat, calendar, attendance, historyReadable: () => true }),
    ...overrideCommands({ calendar, overrides })
  ], config.telegram.adminChatId, senderFor(bot.api))
  const lastReply = (chat: { chatId: number }) => bot.sentTo(chat.chatId).at(-1)?.text ?? ''
  const teamNotices = () => bot.sentTo(TEAM_CHAT).filter(({ text }) => text.includes(CHANGE_NOTICE_SIGNATURE))
  return { bot, store, attendance, overrides, calendar, lastReply, teamNotices }
}

afterEach(() => { mock.timers.reset() })

test('cancelling before the announcement stores it and tells no one; only that training is cancelled', async () => {
  startAt(beforeTraining(30 * HOUR_MS))
  const { overrides, calendar, teamNotices } = build({ announced: false })

  const result = await overrides.cancel(TRAINING, new Date())

  assert.ok('training' in result && result.teamTold === 'notAnnounced')
  assert.equal(calendar.trainingStartingAt(TRAINING)?.cancelled, true)
  assert.equal(calendar.trainingStartingAt(NEXT_TRAINING)?.cancelled, false)
  assert.deepEqual(teamNotices(), [])
})

test('cancelling after the announcement replies on it once, and disarms its checks', async () => {
  startAt(beforeTraining(4 * HOUR_MS))
  const { overrides, attendance, bot, teamNotices } = build()
  attendance.armNextChecks(new Date())

  await overrides.cancel(TRAINING, new Date())

  const [notice] = teamNotices()
  assert.equal(teamNotices().length, 1)
  assert.equal(notice.options.reply_to_message_id, TRAINING_POST_ID)
  assert.ok(notice.text.includes(EMOJIS.CROSS_MARK))
  const sentBefore = bot.sent.length
  await advance(4 * HOUR_MS)
  assert.equal(bot.sent.length, sentBefore)
})

test('moving after the announcement replies with the new start and place, and re-arms the checks from it', async () => {
  startAt(beforeTraining(4 * HOUR_MS))
  const { overrides, attendance, bot, teamNotices } = build()
  attendance.armNextChecks(new Date())

  await overrides.move(TRAINING, { startsAt: at(2027, 6, 9, 20, 15), location: { name: 'Beach' } }, new Date())

  const [notice] = teamNotices()
  assert.ok(notice.text.includes('20:15'))
  assert.ok(notice.text.includes('Beach'))
  // Regular 19:30 start: reminder due in 1h; moved to 20:15: in 1h45
  await advance(HOUR_MS)
  assert.equal(bot.sentTo(TEAM_CHAT).length, 1)
  await advance(45 * MINUTE_MS)
  assert.equal(bot.sentTo(TEAM_CHAT).length, 2)
})

test('moving or cancelling a training announced days ahead tells the team on its announcement, after a restart too', async () => {
  startAt(beforeTraining(3 * 24 * HOUR_MS))
  const posts = makeFakeTrainingStore()
  await posts.recordSent(config.telegram.teamChat, { trainingAt: NEXT_TRAINING, post: 'announcement', messageId: 77, sentAt: new Date() })
  const { overrides, attendance, teamNotices } = build({ announced: false, posts })
  await attendance.armNextChecks(new Date())

  await overrides.move(NEXT_TRAINING, { location: { name: 'Beach' } }, new Date())
  await overrides.cancel(NEXT_TRAINING, new Date())
  await overrides.cancel(TRAINING, new Date())

  assert.deepEqual(teamNotices().map(({ options }) => options.reply_to_message_id), [77, 77])
})

test('undo brings the regular training back and tells the team it was announced', async () => {
  startAt(beforeTraining(4 * HOUR_MS))
  const { overrides, calendar, teamNotices } = build()
  await overrides.cancel(TRAINING, new Date())

  await overrides.undo(TRAINING, new Date())

  assert.equal(calendar.trainingStartingAt(TRAINING)?.cancelled, false)
  assert.deepEqual(overrides.active(new Date()), [])
  assert.equal(teamNotices().length, 2)
})

test('a training that already started, or no training at all, changes nothing', async () => {
  startAt(beforeTraining(-MINUTE_MS))
  const { overrides, store, teamNotices } = build()

  assert.ok('refused' in await overrides.cancel(TRAINING, new Date()))
  assert.ok('refused' in await overrides.cancel(at(2027, 6, 10, 19, 30), new Date()))
  assert.deepEqual(store.all(), [])
  assert.deepEqual(teamNotices(), [])
})

test('an override survives a restart and the purge deletes it with its training rows', async () => {
  const database = await migratedDatabase()
  const first = overrideRows(database)
  await first.load()
  await first.save({ trainingAt: TRAINING, cancelled: false, startsAt: at(2027, 6, 9, 20, 15), location: { name: 'Beach', url: 'https://maps.example/beach' } })
  await first.save({ trainingAt: NEXT_TRAINING, cancelled: true })

  const restarted = overrideRows(database)
  await restarted.load()
  const calendar = trainingCalendar(() => config.team, restarted.all, () => [])
  assert.deepEqual(calendar.trainingStartingAt(TRAINING)?.startsAt, at(2027, 6, 9, 20, 15))
  assert.equal(calendar.trainingStartingAt(TRAINING)?.location.url, 'https://maps.example/beach')
  assert.equal(calendar.trainingStartingAt(NEXT_TRAINING)?.cancelled, true)

  await sentPosts(database).deleteTrainingsBefore(NEXT_TRAINING)
  const afterPurge = overrideRows(database)
  await afterPurge.load()
  assert.deepEqual(afterPurge.all().map(({ trainingAt }) => trainingAt), [NEXT_TRAINING])
})

test('/cancel offers the next trainings as buttons, and a tap cancels the one tapped', async () => {
  startAt(beforeTraining(30 * HOUR_MS))
  const { bot, calendar, lastReply } = build({ announced: false })

  await bot.command('/cancel', ADMIN)
  const { options, messageId } = bot.sentTo(ADMIN.chatId)[0]
  const buttons = (options.reply_markup as { inline_keyboard: Array<Array<{ callback_data: string }>> }).inline_keyboard.flat()
  assert.equal(buttons.length, 4)

  await bot.tap(buttons[1].callback_data, { ...ADMIN, messageId })

  assert.equal(calendar.trainingStartingAt(NEXT_TRAINING)?.cancelled, true)
  assert.equal(calendar.trainingStartingAt(TRAINING)?.cancelled, false)
  assert.ok(lastReply(ADMIN).includes(EMOJIS.CHECK_MARK))
})

test('/move changes the time and place of that day\'s training, and /training shows it', async () => {
  startAt(beforeTraining(30 * HOUR_MS))
  const { bot, lastReply } = build({ announced: false })

  await bot.command('/move 2027-06-09 20:15 [Beach](https://maps.example/beach)', ADMIN)
  await bot.command('/training', PLAYER)

  assert.ok(lastReply(PLAYER).includes('20:15'))
  assert.ok(lastReply(PLAYER).includes('Beach'))
})

test('/overrides lists the changed trainings, and Undo restores one', async () => {
  startAt(beforeTraining(30 * HOUR_MS))
  const { bot, calendar } = build({ announced: false })
  await bot.command('/move 2027-06-09 - Beach', ADMIN)

  await bot.command('/overrides', ADMIN)
  const { options, messageId } = bot.sentTo(ADMIN.chatId).at(-1)!
  const [undo] = (options.reply_markup as { inline_keyboard: Array<Array<{ callback_data: string }>> }).inline_keyboard.flat()
  await bot.tap(undo.callback_data, { ...ADMIN, messageId })

  assert.equal(calendar.trainingStartingAt(TRAINING)?.location.name, config.team.seasons.summer.location.name)
})

test('invalid /move arguments are named in the reply and store nothing', async () => {
  startAt(beforeTraining(30 * HOUR_MS))
  const { bot, store, lastReply } = build({ announced: false })

  for (const args of ['', '2027-02-30 20:00', '2027-06-09 25:00', '2027-06-09 -', '2027-06-09 - [Hall](not a url)', '2027-06-10 20:00']) {
    await bot.command(`/move ${args}`, ADMIN)
    assert.ok(lastReply(ADMIN).includes(EMOJIS.CROSS_MARK), args)
  }
  assert.deepEqual(store.all(), [])
})

test('the override commands are ignored outside the admin chat', async () => {
  startAt(beforeTraining(30 * HOUR_MS))
  const { bot, store } = build({ announced: false })

  await bot.command('/move 2027-06-09 20:15', PLAYER)
  await bot.command('/cancel', PLAYER)

  assert.deepEqual(store.all(), [])
  assert.equal(bot.sentTo(PLAYER.chatId).some(({ options }) => options.reply_markup !== undefined), false)
})

test('a /move date is read as a local day and its time as that day\'s wall clock', () => {
  const request = parseMove('2027-06-09 07:05')
  assert.ok('day' in request)
  assert.deepEqual(request.day, at(2027, 6, 9, 0, 0))
  assert.deepEqual(request.time, { hour: 7, minute: 5 })
})

test('a second move keeps what the first changed: the place, then the time', async () => {
  startAt(beforeTraining(30 * HOUR_MS))
  const { bot, calendar } = build({ announced: false })

  await bot.command('/move 2027-06-09 - Beach', ADMIN)
  await bot.command('/move 2027-06-09 20:15', ADMIN)
  assert.equal(calendar.trainingStartingAt(TRAINING)?.location.name, 'Beach')
  assert.deepEqual(calendar.trainingStartingAt(TRAINING)?.startsAt, at(2027, 6, 9, 20, 15))

  await bot.command('/move 2027-06-09 - Gym', ADMIN)
  assert.equal(calendar.trainingStartingAt(TRAINING)?.location.name, 'Gym')
  assert.deepEqual(calendar.trainingStartingAt(TRAINING)?.startsAt, at(2027, 6, 9, 20, 15))
})

test('when the team cannot be told, the change stands, its checks follow, and the reply says the team does not know', async () => {
  startAt(beforeTraining(4 * HOUR_MS))
  const { bot, attendance, calendar, lastReply } = build({ failingChat: TEAM_CHAT })
  attendance.armNextChecks(new Date())

  await bot.command('/move 2027-06-09 20:15', ADMIN)

  const training = calendar.trainingStartingAt(TRAINING)
  assert.deepEqual(training?.startsAt, at(2027, 6, 9, 20, 15))
  const reminder = training && attendance.checksOf(training).attendanceReminder
  assert.deepEqual(reminder, { state: 'armed', at: at(2027, 6, 9, 17, 15) })
  assert.ok(lastReply(ADMIN).includes(EMOJIS.CHECK_MARK))
  assert.ok(lastReply(ADMIN).includes(EMOJIS.WARNING))
})

test('a training moved later can still be cancelled past its regular start, but not put back to it', async () => {
  startAt(beforeTraining(30 * HOUR_MS))
  const { overrides, calendar } = build({ announced: false })
  await overrides.move(TRAINING, { startsAt: at(2027, 6, 9, 21, 30) }, new Date())
  const pastRegularStart = at(2027, 6, 9, 20, 0)

  assert.equal(overrides.active(pastRegularStart).length, 1)
  assert.ok('refused' in await overrides.undo(TRAINING, pastRegularStart))
  assert.ok('training' in await overrides.cancel(TRAINING, pastRegularStart))
  assert.equal(calendar.trainingStartingAt(TRAINING)?.cancelled, true)
})
