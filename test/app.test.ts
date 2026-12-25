import '#test/helpers/testEnv'
import { test, afterEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import { Bot, type Transformer } from 'grammy'
import { SHUTDOWN_DEADLINE_MS, buildApp } from '#app'
import { calendarOf, practices, testConfig } from '#test/fixtures/config'
import { settle } from '#test/helpers/clock'
import { migratedDatabase } from '#test/helpers/database'
import { openDatabase } from '#adapters/db/database'
import { sentPosts } from '#adapters/db/sentPosts'
import { teamSettings } from '#adapters/db/teamSettings'
import { DEFAULT_TEAM_SETTINGS } from '#config/teamSettings'
import { seedQuizQuestions } from '#adapters/db/quizBank'
import { QUIZ_QUESTIONS } from '#quiz/data/index'

afterEach(() => { mock.timers.reset() })

const RESULTS: Record<string, unknown> = {
  getMe: { id: 1, is_bot: true, first_name: 'Dot', username: 'dot_bot' },
  getUpdates: [],
  sendPoll: { message_id: 7, poll: { id: 'p7' } }
}

/** A grammY bot whose every Bot API call is answered offline; a long poll waits until polling stops. `polls` gets each getUpdates payload. */
const offlineBot = (polls: Array<Record<string, unknown>> = []) => {
  const bot = new Bot('1000:test-token')
  const offline: Transformer = async (_prev, method, payload, signal) => {
    if (method === 'getUpdates') polls.push(payload)
    if (method === 'getUpdates' && 'timeout' in payload) await new Promise(resolve => { signal?.addEventListener('abort', resolve) })
    // The library boundary: each method's result type is generic over the method name
    return { ok: true, result: RESULTS[method] ?? true } as Awaited<ReturnType<Transformer>>
  }
  bot.api.config.use(offline)
  return bot
}

const until = async (done: () => boolean | Promise<boolean>) => {
  for (let tries = 0; !await done(); tries++) {
    assert.ok(tries < 500, 'never happened')
    await new Promise(resolve => setTimeout(resolve, 10))
  }
}

/** The handles open now that were not in `before`; the runner's own come and go. */
const openedSince = (before: string[]) => {
  const left = [...before]
  return process.getActiveResourcesInfo().filter(handle => {
    // A file read or write in flight (the coverage writer's) ends by itself: it is no open handle
    if (handle.startsWith('FSReq')) return false
    const index = left.indexOf(handle)
    if (index === -1) return true
    left.splice(index, 1)
    return false
  })
}

test('a started app, once stopped, leaves no open handle: polling, cron, timers, health server', async () => {
  const before = process.getActiveResourcesInfo()
  const bot = offlineBot()
  const app = buildApp(testConfig(), { bot, ollama: null, database: await migratedDatabase() }, 0, '0.0.0')

  await app.start(error => { assert.fail(`polling stopped: ${String(error)}`) })
  assert.ok(bot.isRunning())
  assert.notDeepEqual(openedSince(before), [])

  await app.stop()
  await settle()

  assert.equal(bot.isRunning(), false)
  assert.deepEqual(openedSince(before), [])
})

test('polling asks Telegram for commands, button taps, reactions and poll votes: a type left out never reaches the bot', async () => {
  const polls: Array<Record<string, unknown>> = []
  const app = buildApp(testConfig(), { bot: offlineBot(polls), ollama: null, database: await migratedDatabase() }, 0, '0.0.0')

  await app.start(error => { assert.fail(`polling stopped: ${String(error)}`) })
  await app.stop()

  const allowed = polls.map(payload => payload.allowed_updates).find(Array.isArray) as string[] | undefined
  for (const type of ['message', 'callback_query', 'message_reaction', 'poll']) assert.ok(allowed?.includes(type), type)
})

test('a vote in a quiz poll the bot posted reaches the database', async () => {
  mock.method(console, 'log', () => {})
  const database = await migratedDatabase()
  await database.quizPost.create({ data: { chatId: '-400', messageId: 7, questionId: 'r1_01', postedAt: new Date(), pollId: 'p7' } })
  const bot = offlineBot()
  const app = buildApp(testConfig(), { bot, ollama: null, database }, 0, '0.0.0')
  await app.start(error => { assert.fail(`polling stopped: ${String(error)}`) })

  const option = (voter_count: number) => ({ persistent_id: String(voter_count), text: 'a', voter_count })
  await bot.handleUpdate({ update_id: 1, poll: { id: 'p7', question: 'Q?', options: [option(1), option(2)], total_voter_count: 3, is_closed: false, is_anonymous: true, type: 'quiz', allows_multiple_answers: false, allows_revoting: false, members_only: false, correct_option_ids: [1] } })

  const post = await database.quizPost.findFirst()
  assert.deepEqual([post?.voters, post?.correct], [3, 2])
  await app.stop()
})

test('stop resolves within the deadline when polling never stops', async () => {
  const database = await migratedDatabase()
  const bot = offlineBot()
  const hanging = mock.method(bot, 'stop', () => new Promise<void>(() => {}))
  // Before building: timers armed for real could not be cleared once setTimeout is mocked
  mock.timers.enable({ apis: ['setTimeout'] })
  const app = buildApp(testConfig(), { bot, ollama: null, database }, 0, '0.0.0')
  await app.start(error => { assert.fail(`polling stopped: ${String(error)}`) })

  let stopped = false
  const stopping = app.stop().then(() => { stopped = true })
  await settle()
  assert.equal(stopped, false)

  mock.timers.tick(SHUTDOWN_DEADLINE_MS)
  await stopping
  assert.ok(stopped)
  hanging.mock.restore()
  await bot.stop()
})

test('each quiz poll carries the button that flags its question, and a tap records the flag', async () => {
  mock.method(console, 'log', () => {})
  const [{ id }] = QUIZ_QUESTIONS
  const from = { id: 11, is_bot: false, first_name: 'Kim' }
  const message = { message_id: 1, date: 0, chat: { id: from.id, type: 'private' as const, first_name: 'Kim' }, from }
  const database = await migratedDatabase()
  await seedQuizQuestions(database, QUIZ_QUESTIONS)
  const bot = offlineBot()
  const calls = new Map<string, Record<string, unknown>>()
  bot.api.config.use(async (prev, method, payload, signal) => {
    const result = await prev(method, payload, signal)
    calls.set(method, payload)
    return result
  })
  const app = buildApp(testConfig(), { bot, ollama: null, database }, 0, '0.0.0')
  await app.start(error => { assert.fail(`polling stopped: ${String(error)}`) })

  await bot.handleUpdate({ update_id: 1, message: { ...message, text: '/quiz' } })
  await until(() => calls.has('sendPoll'))
  assert.ok(JSON.stringify(calls.get('sendPoll')).includes('quiz_flag'))

  await bot.handleUpdate({ update_id: 2, callback_query: { id: 'tap', from, chat_instance: '1', data: `quiz_flag:${id}:typo`, message } })
  await until(async () => await database.quizFlag.count() === 1)

  await app.stop()
})

test('/training counts the 👍 stored in the database', async () => {
  mock.method(console, 'log', () => {})
  // Every day, 11 to 12h from now: the next training is announced, its checks still hours away
  const daily = practices([0, 1, 2, 3, 4, 5, 6].map(day => `${day}:${(new Date().getHours() + 12) % 24}:00`).join())
  const config = testConfig({}, { summer: { practices: daily }, winter: { practices: daily } })
  const { teamChat } = config.telegram
  const { scheduledAt } = calendarOf(config).nextTraining(new Date())
  const database = await migratedDatabase()
  await teamSettings(database).save(config.team)
  await sentPosts(database).recordSent(teamChat, { trainingAt: scheduledAt, post: 'announcement', messageId: 5, sentAt: new Date() })
  for (const actor of ['a', 'b', 'c']) await sentPosts(database).recordReaction(teamChat, { messageId: 5, actor, thumbsUp: true })
  const bot = offlineBot()
  const from = { id: 11, is_bot: false, first_name: 'Kim' }
  const replies: string[] = []
  // The startup catch-up sends this training's key and trainer requests to their chats
  bot.api.config.use(async (prev, method, payload, signal) => {
    if (method === 'sendMessage' && 'text' in payload && 'chat_id' in payload && String(payload.chat_id) === String(from.id)) replies.push(String(payload.text))
    return await prev(method, payload, signal)
  })
  const app = buildApp(config, { bot, ollama: null, database }, 0, '0.0.0')
  await app.start(error => { assert.fail(`polling stopped: ${String(error)}`) })

  await bot.handleUpdate({ update_id: 1, message: { message_id: 1, date: 0, chat: { id: from.id, type: 'private', first_name: 'Kim' }, from, text: '/training' } })
  await until(() => replies.length > 0)

  assert.match(replies[0], /<b>3<\/b>/)
  await app.stop()
})

test('an app started on an empty database stores the built-in team settings and runs on them', async () => {
  mock.method(console, 'log', () => {})
  const database = await migratedDatabase()
  const app = buildApp(testConfig(), { bot: offlineBot(), ollama: null, database }, 0, '0.0.0')
  await app.start(error => { assert.fail(`polling stopped: ${String(error)}`) })

  const stored = teamSettings(database)
  await stored.load(testConfig().team)
  assert.deepEqual(stored.current(), DEFAULT_TEAM_SETTINGS)
  await app.stop()
})

test('a database the bot cannot open stops the start, before polling begins', async () => {
  const bot = offlineBot()
  const database = openDatabase('file:/nonexistent/dir/dot.db')
  const app = buildApp(testConfig(), { bot, ollama: null, database }, 0, '0.0.0')

  await assert.rejects(app.start(error => { assert.fail(`polling stopped: ${String(error)}`) }))
  assert.equal(bot.isRunning(), false)
  await database.$disconnect()
})
