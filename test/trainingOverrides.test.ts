import '#test/helpers/testEnv'
import { test, afterEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import { trainingOverrides } from '#training/application/overrides'
import { trainingOverrides as overrideRows } from '#adapters/db/trainingOverrides'
import { readFileSync } from 'node:fs'
import { auditLog } from '#adapters/db/auditLog'
import { sentPosts } from '#adapters/db/sentPosts'
import { overrideCommands, parseMove } from '#adapters/commands/overrides'
import { publicCommands } from '#adapters/commands/public'
import { routeCommands } from '#adapters/commands/registry'
import { senderFor } from '#adapters/telegram/sender'
import { type OverrideStore } from '#training/ports'
import { isChangeNotice } from '#test/helpers/posts'
import { EMOJIS } from '#shared/emojis'
import { makeFakeBot } from '#test/fakes/bot'
import { TRAINING_POST_ID, makeFakeOverrideStore, makeFakeTrainingHistory, makeFakeTrainingStore } from '#test/fakes/trainingHistory'
import { migratedDatabase } from '#test/helpers/database'
import { HOUR_MS, MINUTE_MS, advance, startAt } from '#test/helpers/clock'
import { SUMMER_TRAINING, at, beforeTraining } from '#test/fixtures/dates'
import { testConfig } from '#test/fixtures/config'
import { trainingCalendar } from '#training/domain/calendar'
import { attendanceMonitor, templateMessages } from '#test/attendanceMonitor'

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
  const history = makeFakeTrainingHistory({ postId: announced ? TRAINING_POST_ID : undefined }, posts)
  const attendance = attendanceMonitor({ config, api: bot.api, calendar, messages, history, store: posts })
  const overrides = trainingOverrides({ config, calendar, store, attendance, messenger: senderFor(bot.api) })
  routeCommands(bot, [
    ...publicCommands({ teamChat: config.telegram.teamChat, calendar, attendance }),
    ...overrideCommands({ calendar, overrides })
  ], config.telegram.adminChatId, senderFor(bot.api))
  const lastReply = (chat: { chatId: number }) => bot.sentTo(chat.chatId).at(-1)?.text ?? ''
  const teamNotices = () => bot.sentTo(TEAM_CHAT).filter(({ text }) => isChangeNotice(text))
  return { bot, store, attendance, overrides, calendar, lastReply, teamNotices }
}

afterEach(() => { mock.timers.reset() })

test('cancelling before the announcement stores it and tells no one; only that training is cancelled', async () => {
  startAt(beforeTraining(30 * HOUR_MS))
  const { overrides, calendar, teamNotices } = build({ announced: false })

  const result = await overrides.cancel(TRAINING, {}, new Date())

  assert.ok('training' in result && result.teamTold === 'notAnnounced')
  assert.equal(calendar.trainingStartingAt(TRAINING)?.cancelled, true)
  assert.equal(calendar.trainingStartingAt(NEXT_TRAINING)?.cancelled, false)
  assert.deepEqual(teamNotices(), [])
})

test('cancelling after the announcement replies on it once, and disarms its checks', async () => {
  startAt(beforeTraining(4 * HOUR_MS))
  const { overrides, attendance, bot, teamNotices } = build()
  attendance.armNextChecks(new Date())

  await overrides.cancel(TRAINING, {}, new Date())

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

  await overrides.move(TRAINING, { startsAt: at(2027, 6, 9, 20, 15), location: { name: 'Beach' } }, undefined, new Date())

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

  await overrides.move(NEXT_TRAINING, { location: { name: 'Beach' } }, undefined, new Date())
  await overrides.cancel(NEXT_TRAINING, {}, new Date())
  await overrides.cancel(TRAINING, {}, new Date())

  assert.deepEqual(teamNotices().map(({ options }) => options.reply_to_message_id), [77, 77])
})

test('a cancel tells the team its reason, escaped, on the announcement and in /training, and a move forgets it', async () => {
  startAt(beforeTraining(4 * HOUR_MS))
  const { overrides, bot, calendar, lastReply, teamNotices } = build()

  await overrides.cancel(TRAINING, { cancelReason: 'Test game <vs Berlin>' }, new Date())
  await bot.command('/training', PLAYER)

  assert.ok(teamNotices()[0]?.text.includes('Test game &lt;vs Berlin&gt;'))
  assert.ok(lastReply(PLAYER).includes('Test game &lt;vs Berlin&gt;'))
  await overrides.move(TRAINING, { location: { name: 'Beach' } }, undefined, new Date())
  assert.equal(calendar.trainingStartingAt(TRAINING)?.cancelReason, undefined)
})

test('a title after the announcement tells the team once that their 👍 still count, and the checks name it', async () => {
  startAt(beforeTraining(4 * HOUR_MS))
  const { overrides, attendance, bot, lastReply, teamNotices } = build()
  attendance.armNextChecks(new Date())

  await overrides.move(TRAINING, { title: 'Testspiel <vs Berlin>' }, 'Ana', new Date())
  await bot.command('/training', PLAYER)

  const [notice] = teamNotices()
  assert.equal(teamNotices().length, 1)
  assert.equal(notice.options.reply_to_message_id, TRAINING_POST_ID)
  assert.ok(notice.text.includes('Testspiel &lt;vs Berlin&gt;'))
  assert.ok(notice.text.includes(EMOJIS.THUMBS_UP))
  assert.ok(lastReply(PLAYER).includes('Testspiel &lt;vs Berlin&gt;'))
  // Same slot: the reminder still comes 3h before the regular start
  await advance(HOUR_MS)
  assert.ok(bot.sentTo(TEAM_CHAT).at(-1)?.text.includes('Testspiel &lt;vs Berlin&gt;'))
})

test('a cancel keeps the earlier changes, title, start and place, and names the title; undo takes them away', async () => {
  startAt(beforeTraining(4 * HOUR_MS))
  const { overrides, calendar, teamNotices } = build()
  await overrides.move(TRAINING, { title: 'Testspiel' }, undefined, new Date())

  await overrides.move(TRAINING, { startsAt: at(2027, 6, 9, 20, 15), location: { name: 'Beach' } }, undefined, new Date())
  await overrides.cancel(TRAINING, {}, new Date())

  const cancelled = calendar.trainingStartingAt(TRAINING)
  assert.deepEqual([cancelled?.cancelled, cancelled?.title, cancelled?.startsAt, cancelled?.location.name], [true, 'Testspiel', at(2027, 6, 9, 20, 15), 'Beach'])
  assert.ok(teamNotices().at(-1)?.text.includes('Testspiel'))
  await overrides.undo(TRAINING, new Date())
  const restored = calendar.trainingStartingAt(TRAINING)
  assert.deepEqual([restored?.title, restored?.startsAt, restored?.location.name], [undefined, TRAINING, config.team.seasons.summer.location.name])
})

test('undo brings the regular training back and tells the team it was announced', async () => {
  startAt(beforeTraining(4 * HOUR_MS))
  const { overrides, calendar, teamNotices } = build()
  await overrides.cancel(TRAINING, {}, new Date())

  await overrides.undo(TRAINING, new Date())

  assert.equal(calendar.trainingStartingAt(TRAINING)?.cancelled, false)
  assert.deepEqual(overrides.active(new Date()), [])
  assert.equal(teamNotices().length, 2)
})

test('a training that already started, or no training at all, changes nothing', async () => {
  startAt(beforeTraining(-MINUTE_MS))
  const { overrides, store, teamNotices } = build()

  assert.ok('refused' in await overrides.cancel(TRAINING, {}, new Date()))
  assert.ok('refused' in await overrides.cancel(at(2027, 6, 10, 19, 30), {}, new Date()))
  assert.deepEqual(store.all(), [])
  assert.deepEqual(teamNotices(), [])
})

test('an override survives a restart and the purge deletes it with its training rows', async () => {
  const database = await migratedDatabase()
  const first = overrideRows(database)
  await first.load()
  await first.save({ trainingAt: TRAINING, cancelled: false, startsAt: at(2027, 6, 9, 20, 15), location: { name: 'Beach', url: 'https://maps.example/beach' } })
  await first.save({ trainingAt: NEXT_TRAINING, cancelled: true, changedBy: 'Ana', cancelReason: 'Test game', title: 'Testspiel' })

  const restarted = overrideRows(database)
  await restarted.load()
  const calendar = trainingCalendar(() => config.team, restarted.all, () => [])
  assert.deepEqual(calendar.trainingStartingAt(TRAINING)?.startsAt, at(2027, 6, 9, 20, 15))
  assert.equal(calendar.trainingStartingAt(TRAINING)?.location.url, 'https://maps.example/beach')
  assert.equal(calendar.trainingStartingAt(NEXT_TRAINING)?.cancelled, true)
  assert.equal(calendar.trainingStartingAt(NEXT_TRAINING)?.changedBy, 'Ana')
  assert.equal(calendar.trainingStartingAt(NEXT_TRAINING)?.cancelReason, 'Test game')
  assert.equal(calendar.trainingStartingAt(NEXT_TRAINING)?.title, 'Testspiel')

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
  assert.equal(calendar.trainingStartingAt(NEXT_TRAINING)?.changedBy, 'Player')
  assert.equal(calendar.trainingStartingAt(TRAINING)?.cancelled, false)
  assert.ok(lastReply(ADMIN).includes(EMOJIS.CHECK_MARK))
})

test('a change keeps who made it, the next change names its own maker or none, and undo forgets it', async () => {
  startAt(beforeTraining(30 * HOUR_MS))
  const { overrides, calendar } = build({ announced: false })
  const changedBy = () => calendar.trainingStartingAt(TRAINING)?.changedBy

  await overrides.cancel(TRAINING, { changedBy: 'Ana' }, new Date())
  assert.equal(changedBy(), 'Ana')
  await overrides.move(TRAINING, { location: { name: 'Beach' } }, undefined, new Date())
  assert.equal(changedBy(), undefined)
  await overrides.move(TRAINING, { startsAt: at(2027, 6, 9, 20, 15) }, 'Ben', new Date())
  assert.equal(changedBy(), 'Ben')
  await overrides.undo(TRAINING, new Date())
  assert.equal(changedBy(), undefined)
})

test('the migration names who made a change from the panel before names were kept, if the override is still that change', async () => {
  const database = await migratedDatabase()
  const rows = overrideRows(database)
  await rows.load()
  const record = auditLog(database)
  let minute = 0
  const panel = (action: string, name: string, scheduledAt: Date) =>
    record({ at: at(2027, 6, 1, 10, minute++), user: { telegramId: '1', name }, action, before: { scheduledAt }, after: undefined })
  const [moved, viaTelegram] = [at(2027, 6, 16, 19, 30), at(2027, 6, 20, 19, 0)]
  await panel('cancelTraining', 'Ana', TRAINING)
  await panel('moveTraining', 'Ben', NEXT_TRAINING)
  await panel('cancelTraining', 'Cleo', NEXT_TRAINING)
  // Cancelled from the panel, then undone and moved from Telegram
  await panel('cancelTraining', 'Dan', moved)
  for (const trainingAt of [TRAINING, NEXT_TRAINING, viaTelegram]) await rows.save({ trainingAt, cancelled: true })
  await rows.save({ trainingAt: moved, cancelled: false, location: { name: 'Beach' } })

  const backfill = readFileSync('prisma/migrations/20261219090000_training_override_changed_by/migration.sql', 'utf8').split(/;\s*$/m).find(statement => statement.includes('UPDATE'))
  await database.$executeRawUnsafe(backfill ?? '')

  const reloaded = overrideRows(database)
  await reloaded.load()
  const nameOf = (training: Date) => reloaded.all().find(({ trainingAt }) => trainingAt.getTime() === training.getTime())?.changedBy
  assert.deepEqual([TRAINING, NEXT_TRAINING, moved, viaTelegram].map(nameOf), ['Ana', 'Cleo', undefined, undefined])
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
  await overrides.move(TRAINING, { startsAt: at(2027, 6, 9, 21, 30) }, undefined, new Date())
  const pastRegularStart = at(2027, 6, 9, 20, 0)

  assert.equal(overrides.active(pastRegularStart).length, 1)
  assert.ok('refused' in await overrides.undo(TRAINING, pastRegularStart))
  assert.ok('training' in await overrides.cancel(TRAINING, {}, pastRegularStart))
  assert.equal(calendar.trainingStartingAt(TRAINING)?.cancelled, true)
})
