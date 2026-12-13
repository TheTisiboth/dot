import './helpers/testEnv'
import { type Training } from '#training/domain/calendar'
import { type TrainingOverride } from '#training/domain/overrides'
import { test, afterEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import { routeCommands } from '#adapters/commands/registry'
import { trainingStatus } from '#training/application/status'
import { healthCommand, statusCommand } from '#adapters/commands/status'
import { type Check } from '#adapters/http/server'
import { AttendanceMonitor } from '#training/application/attendance'
import { llmWriter } from '#adapters/ollama/llmWriter'
import { trainingMessages } from '#training/application/messages'
import { RulesQuizService } from '#quiz/application/service'
import { answerTimeFor } from '#quiz/domain/answer'
import { EMOJIS } from '#shared/emojis'
import { formatClock, formatDate } from '#shared/formatters'
import { makeFakeBot } from './fakes/bot'
import { type ChatHistory, makeFakeTrainingHistory, makeFakeTrainingStore } from './fakes/trainingHistory'
import { makeFakeQuizBank, makeFakeQuizPublisher, makeFakeQuizStore } from './fakes/rulesQuiz'
import { SUMMER_TRAINING, at, beforeTraining } from './fixtures/dates'
import { HOUR_MS, startAt } from './helpers/clock'
import { calendarWith, cancelled, testConfig } from './fixtures/config'
import { senderFor } from '#adapters/telegram/sender'
import { timer } from '#adapters/scheduler/timer'
import { type NextTraining } from '#quiz/ports'

// A supergroup id, so the announcement gets a t.me link
const TEAM_CHAT_ID = '-1001234'
const POST_ID = 77
// A count no other figure of the reply contains
const ATTENDING = 55
// testConfig keeps the default attendance timing: reminder 3h, cancellation 1h before the training
const REMINDER_AT = formatClock(beforeTraining(3 * HOUR_MS))
const CANCELLATION_AT = formatClock(beforeTraining(HOUR_MS))

const build = ({ env = {}, history: chat = {}, override }: { env?: Record<string, string>; history?: Partial<ChatHistory>; override?: (training: Training) => TrainingOverride } = {}) => {
  const config = testConfig({ TEAM_CHAT_ID, ...env })
  const bot = makeFakeBot()
  const calendar = calendarWith(config, override)
  const nextTraining: NextTraining = { mode: () => 'outdoor' }
  const history = makeFakeTrainingHistory({ thumbsUp: ATTENDING, ...chat })
  let historyReads = 0
  const countedHistory = { ...history, getThumbsUpCount: async () => { historyReads++; return await history.getThumbsUpCount() } }
  const attendance = new AttendanceMonitor(config, () => config.team, calendar, trainingMessages(llmWriter(config.ollama, null, () => true)), countedHistory, senderFor(bot.api), timer, makeFakeTrainingStore())
  const rulesQuiz = new RulesQuizService(config.rulesChat, () => config.team, makeFakeQuizPublisher(), nextTraining, { getAskedQuizIds: async () => [], getLatestQuiz: async () => undefined }, timer, makeFakeQuizBank(), makeFakeQuizStore())
  const dependencies: Record<string, Check> = { telegram: { status: 'ok' }, mtproto: { status: 'ok' }, ollama: { status: 'disabled' } }
  routeCommands(bot, [statusCommand({ config, settings: () => config.team, status: trainingStatus(calendar, attendance), rulesQuiz, nextTraining, dependencies: async () => dependencies, startedAt: new Date(), version: '9.9.9' })], config.telegram.adminChatId, senderFor(bot.api))

  const admin = { chatId: Number(config.telegram.adminChatId) }
  const status = async (): Promise<string> => {
    await bot.command('/status', admin)
    const replies = bot.sentTo(admin.chatId)
    assert.equal(replies.length, 1)
    return replies[0].text
  }
  return { bot, calendar, attendance, rulesQuiz, dependencies, status, historyReads: () => historyReads }
}

afterEach(() => { mock.timers.reset() })

test('before the announcement is due, /status shows the next training and when the announcement goes out', async () => {
  startAt(beforeTraining(30 * HOUR_MS))
  const { status } = build({ history: { postId: undefined } })

  const reply = await status()

  assert.ok(reply.includes(formatDate(SUMMER_TRAINING.at)))
  assert.ok(reply.includes(testConfig().team.seasons.summer.location.name))
  assert.ok(reply.includes(formatDate(at(2027, 6, 8))), 'the day before the training')
  assert.equal(reply.includes('t.me'), false)
})

test('after the announcement, /status links it, counts the players and shows both checks armed', async () => {
  startAt(beforeTraining(20 * HOUR_MS))
  const { status, attendance, calendar } = build()
  attendance.track(calendar.nextTraining(new Date()), POST_ID, new Date())

  const reply = await status()

  assert.ok(reply.includes(`t.me/c/1234/${POST_ID}`))
  assert.ok(reply.includes(String(ATTENDING)))
  assert.ok(reply.includes(REMINDER_AT))
  assert.ok(reply.includes(CANCELLATION_AT))
})

test('for a cancelled training, /status flags it and arms no check', async () => {
  startAt(beforeTraining(20 * HOUR_MS))
  const { status, attendance } = build({ override: cancelled })
  attendance.armNextChecks(new Date())

  const reply = await status()

  assert.ok(reply.includes(EMOJIS.CROSS_MARK))
  assert.equal(reply.includes(REMINDER_AT), false)
  assert.equal(reply.includes(CANCELLATION_AT), false)
})

test('with a quiz answer pending, /status names the question and when its answer goes out', async () => {
  startAt(beforeTraining(20 * HOUR_MS))
  const { status, rulesQuiz } = build()
  const question = await rulesQuiz.postNext(new Date())

  const reply = await status()

  assert.ok(reply.includes(question.id))
  assert.ok(reply.includes(formatClock(answerTimeFor(new Date(), testConfig().team.rulesQuiz.answerDelayMinutes))))
})

test('with MTProto down, /status says so without reading the history, and still shows the rest', async () => {
  startAt(beforeTraining(20 * HOUR_MS))
  const { status, attendance, calendar, dependencies, rulesQuiz, historyReads } = build()
  attendance.track(calendar.nextTraining(new Date()), POST_ID, new Date())
  const question = await rulesQuiz.postNext(new Date())
  dependencies.mtproto = { status: 'down' }

  const reply = await status()

  assert.equal(historyReads(), 0)
  assert.ok(reply.includes(EMOJIS.CROSS_MARK), 'a dependency shown down')
  assert.ok(reply.includes(formatDate(SUMMER_TRAINING.at)))
  assert.ok(reply.includes(`t.me/c/1234/${POST_ID}`), 'the post this process knows')
  assert.ok(reply.includes(REMINDER_AT))
  assert.ok(reply.includes(question.id))
})

test('an announcement that should be out but is not in the team chat is flagged, with nothing said to be due', async () => {
  startAt(beforeTraining(20 * HOUR_MS))
  const { status } = build({ history: { postId: undefined } })

  const reply = await status()

  assert.ok(reply.includes(EMOJIS.WARNING))
  assert.equal(reply.includes('t.me'), false)
  assert.equal(reply.includes(formatDate(beforeTraining(24 * HOUR_MS))), false, 'no date for an announcement already due')
})

test('with MTProto down and no announcement known, /status does not claim it is missing', async () => {
  startAt(beforeTraining(20 * HOUR_MS))
  const { status, dependencies } = build({ history: { postId: undefined } })
  dependencies.mtproto = { status: 'down' }

  const reply = await status()

  assert.equal(reply.includes(EMOJIS.WARNING), false)
  assert.equal(reply.includes('t.me'), false)
})

test('/status from another chat is ignored silently', async () => {
  startAt(beforeTraining(20 * HOUR_MS))
  const { bot } = build()

  await bot.command('/status', { chatId: 555 })

  assert.deepEqual(bot.sent, [])
})

test('/status names the store the quiz history is read from first, and DATABASE_PRIMARY flips it', async () => {
  startAt(beforeTraining(20 * HOUR_MS))
  const storageLine = async (primary: string) =>
    (await build({ env: { DATABASE_PRIMARY: primary } }).status()).split('\n').find(line => /MTProto.*database|database.*MTProto/i.test(line)) ?? ''

  assert.match(await storageLine('false'), /MTProto.*database/i)
  assert.match(await storageLine('true'), /database.*MTProto/i)
})

test('/health details each dependency in the admin chat, errors escaped, and is ignored elsewhere', async () => {
  const config = testConfig()
  const bot = makeFakeBot()
  const checks: Record<string, Check> = { telegram: { status: 'ok', responseTimeMs: 12 }, ollama: { status: 'down', error: 'connect <refused>' } }
  routeCommands(bot, [healthCommand(async () => checks)], config.telegram.adminChatId, senderFor(bot.api))

  await bot.command('/health', { chatId: Number(config.telegram.teamChat.chatId) })
  assert.equal(bot.sent.length, 0)

  await bot.command('/health', { chatId: Number(config.telegram.adminChatId) })
  const [reply] = bot.sentTo(config.telegram.adminChatId)
  assert.ok(reply?.text.includes('12 ms'))
  assert.ok(reply?.text.includes('connect &lt;refused&gt;'))
})
