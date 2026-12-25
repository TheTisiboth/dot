import './helpers/testEnv'
import { test, beforeEach, afterEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import { type Api, InputFile } from 'grammy'
import { findQuizQuestion, QUIZ_QUESTIONS } from '#quiz/data'
import { QUIZ_PART_NAMES, type RulesQuizDeps, RulesQuizService } from '#quiz/application/service'
import { quizPublisher } from '#quiz/application/publisher'
import { answerTimeFor } from '#quiz/domain/answer'
import { type LatestQuiz, type QuizHistory } from '#quiz/ports'
import { type SeasonType } from '#training/domain/calendar'
import { type BankQuestion } from '#quiz/domain/question'
import { makeFakeQuizBank, makeFakeQuizStore } from './fakes/rulesQuiz'
import { testConfig } from './fixtures/config'
import { flagButtons } from '#adapters/commands/quizFlags'
import { senderFor } from '#adapters/telegram/sender'
import { type NextTraining } from '#quiz/ports'
import { type ChatTarget } from '#shared/chat'
import { failureAlert } from '#shared/report'
import { timer } from '#adapters/scheduler/timer'
import { quizPosts } from '#adapters/db/quizPosts'
import { migratedDatabase } from './helpers/database'
import { askedIn } from './helpers/posts'

interface Call {
  method: 'sendPhoto' | 'sendMessage' | 'sendPoll';
  chatId: string;
  content: unknown;
  options: Record<string, unknown>;
  extra?: unknown;
  messageId: number;
}

const RULES_CHAT = { chatId: '-400', threadId: 7 }
const flush = async () => await new Promise(resolve => setImmediate(resolve))

let calls: Call[]
let alerts: string[]
let askedIds: string[]
let historyError: Error | undefined
let historyReads: Array<{ chatId: string; threadId?: number }>
let latestQuiz: LatestQuiz | undefined

const bot = (() => {
  let nextId = 100
  const record = (method: Call['method']) => async (chatId: string, content: unknown, ...rest: unknown[]) => {
    const options = (method === 'sendPoll' ? rest[1] : rest[0]) as Record<string, unknown>
    const extra = method === 'sendPoll' ? rest[0] : undefined
    const messageId = nextId++
    calls.push({ method, chatId, content, options, extra, messageId })
    return { message_id: messageId, ...(method === 'sendPoll' && { poll: { id: `poll-${messageId}` } }) }
  }
  return {
    sendPhoto: record('sendPhoto'),
    sendMessage: record('sendMessage'),
    sendPoll: record('sendPoll'),
    stopPoll: async () => { throw new Error('the poll must stay open') }
  }
})() as unknown as Api

const seasonOf = (season: SeasonType): NextTraining => ({ mode: () => season === 'winter' ? 'indoor' : 'outdoor' })

const reader = {
  getAskedQuizIds: async ({ chatId, threadId }: ChatTarget) => {
    historyReads.push({ chatId, threadId })
    if (historyError) throw historyError
    return askedIds
  },
  getLatestQuiz: async () => latestQuiz
} as unknown as QuizHistory

const publisher = quizPublisher(senderFor(bot), flagButtons)
const bank = makeFakeQuizBank()
let store = makeFakeQuizStore()

const CONFIG = testConfig()
const RULES_QUIZ = CONFIG.team.rulesQuiz
const quizSettings = (rulesQuiz: typeof RULES_QUIZ) => () => ({ ...CONFIG.team, rulesQuiz })
const DISABLED = { ...RULES_QUIZ, enabled: false }

const serviceWith = (given: Partial<RulesQuizDeps>) =>
  new RulesQuizService({ chat: CONFIG.rulesChat, settings: quizSettings(RULES_QUIZ), publisher, nextTraining: seasonOf('winter'), history: reader, timer, bank, store, alertFailures: failureAlert(async text => { alerts.push(text) }), ...given })
const service = (season: SeasonType = 'winter', rulesQuiz = RULES_QUIZ) => serviceWith({ nextTraining: seasonOf(season), settings: quizSettings(rulesQuiz) })

const question = (id: string): BankQuestion => {
  const q = findQuizQuestion(id)
  assert.ok(q, id)
  return q
}

// Posting arms a real answer timer, a day away: left real, it would keep the test process alive
beforeEach(() => { mock.timers.enable({ apis: ['setTimeout'] }) })
afterEach(() => { mock.timers.reset() })

beforeEach(() => {
  calls = []
  alerts = []
  askedIds = []
  historyError = undefined
  historyReads = []
  latestQuiz = undefined
  store = makeFakeQuizStore()
})

test('signal question: photo, then the poll replying to it, in the topic', async () => {
  await publisher.post(RULES_CHAT, question('sig_01'))

  assert.deepEqual(calls.map(c => c.method), ['sendPhoto', 'sendPoll'])
  const [photo, poll] = calls
  assert.ok(photo.content instanceof InputFile)
  assert.equal(photo.content.filename, '01-foul.png')
  assert.equal(photo.options.message_thread_id, 7)
  assert.equal(poll.options.reply_to_message_id, photo.messageId)
  assert.equal(poll.options.message_thread_id, 7)
})

test('poll is an anonymous quiz pointing at the right answer', async () => {
  for (let i = 0; i < 10; i++) {
    calls = []
    await publisher.post(RULES_CHAT, question('r1_01'))

    assert.deepEqual(calls.map(c => c.method), ['sendPoll'])
    const [poll] = calls
    const options = poll.extra as string[]
    assert.equal(askedIn(poll.options), 'r1_01')
    assert.equal(poll.options.is_anonymous, true)
    assert.equal(poll.options.type, 'quiz')
    assert.equal(options[(poll.options.correct_option_ids as number[])[0]], question('r1_01').answer)
    assert.equal(poll.options.reply_to_message_id, undefined)
    assert.deepEqual([...options].sort(), [question('r1_01').answer, ...question('r1_01').wrong].sort())
  }
})

test('long question: text first, then a short poll replying to it', async () => {
  const long = { ...question('r1_01'), question: 'x'.repeat(295) }
  await publisher.post(RULES_CHAT, long)

  assert.deepEqual(calls.map(c => c.method), ['sendMessage', 'sendPoll'])
  assert.ok((calls[0].content as string).endsWith(long.question))
  assert.equal(calls[1].options.reply_to_message_id, calls[0].messageId)
  assert.equal(askedIn(calls[1].options), 'r1_01')
})

test('no topic: no thread option', async () => {
  await publisher.post({ chatId: '-400' }, question('r1_01'))
  assert.equal('message_thread_id' in calls[0].options, false)
})

test('postNext reads the rules chat\'s history and picks for the season mode', async () => {
  for (let i = 0; i < 20; i++) {
    calls = []
    const posted = await service('winter').postNext(new Date())
    assert.ok(posted.modes.includes('indoor'), posted.id)
    assert.ok(!askedIds.includes(posted.id), `${posted.id} repeated`)
    askedIds.unshift(posted.id)
  }
  assert.deepEqual(historyReads[0], RULES_CHAT)
  assert.ok(calls.every(c => c.chatId === RULES_CHAT.chatId))
})

test('summer picks outdoor questions', async () => {
  for (let i = 0; i < 20; i++) assert.ok((await service('summer').postNext(new Date())).modes.includes('outdoor'))
})

test('postNext fails without RULES_CHAT_ID', async () => {
  await assert.rejects(serviceWith({ chat: undefined }).postNext(new Date()), /RULES_CHAT_ID/)
})

test('sendScheduled does nothing when disabled', async () => {
  await service('winter', DISABLED).sendScheduled(new Date())
  assert.equal(historyReads.length, 0)
  assert.equal(calls.length, 0)
})

test('a catch-up posts no quiz when one went out since the run it missed', async () => {
  latestQuiz = { messageId: 1, questionId: QUIZ_QUESTIONS[0].id, postedAt: new Date(2027, 5, 8, 19, 31), answered: false }

  const result = await service().sendScheduled(new Date(2027, 5, 8, 20, 0), new Date(2027, 5, 8, 19, 30))

  assert.equal(result.status, 'skipped')
  assert.equal(calls.length, 0)
})

test('a catch-up posts the quiz when the latest one is older than the run it missed', async () => {
  latestQuiz = { messageId: 1, questionId: QUIZ_QUESTIONS[0].id, postedAt: new Date(2027, 5, 5, 19, 0), answered: true }

  const result = await service().sendScheduled(new Date(2027, 5, 8, 20, 0), new Date(2027, 5, 8, 19, 30))

  assert.equal(result.status, 'sent')
  assert.equal(calls.at(-1)?.method, 'sendPoll')
})

test('sendScheduled never throws, so the training post is never affected', async () => {
  historyError = new Error('database locked')
  await service().sendScheduled(new Date())
  assert.equal(calls.length, 0)
})

test('a hung history read ends in an error, then one retry later posts the quiz', async () => {
  let hang = true
  const quiz = serviceWith({
    history: {
      getAskedQuizIds: async () => hang ? await new Promise<string[]>(() => undefined) : []
    } as unknown as QuizHistory,
    store: makeFakeQuizStore()
  })

  const sent = quiz.sendScheduled(new Date())
  await flush()
  mock.timers.tick(3 * 60_000)
  await sent
  assert.equal(calls.length, 0)

  hang = false
  mock.timers.tick(10 * 60_000)
  await flush()
  await flush()
  assert.deepEqual(calls.map(c => c.method).at(-1), 'sendPoll')
})

test('a hung post does not block the next one', async () => {
  let hang = true
  const quiz = serviceWith({
    history: {
      getAskedQuizIds: async () => hang ? await new Promise<string[]>(() => undefined) : []
    } as unknown as QuizHistory,
    store: makeFakeQuizStore()
  })

  const stuck = assert.rejects(quiz.postNext(new Date()), /timed out/)
  await flush()
  mock.timers.tick(3 * 60_000)
  await stuck

  hang = false
  assert.ok(await quiz.postNext(new Date()))
})

test('the retry gives up after one more failure, and tells the admins', async () => {
  historyError = new Error('database locked')
  await service().sendScheduled(new Date())
  mock.timers.tick(10 * 60_000)
  await flush()
  assert.equal(historyReads.length, 2)
  mock.timers.tick(60 * 60_000)
  await flush()
  assert.equal(historyReads.length, 2)
  assert.equal(calls.length, 0)
  assert.equal(alerts.length, 1)
  assert.ok(alerts[0].includes(QUIZ_PART_NAMES.quiz) && alerts[0].includes('database locked'))
})

test('overlapping posts run one after another, so they never read the same history', async () => {
  // One indoor question left: without the queue both posts would read this history and pick it
  const indoor = QUIZ_QUESTIONS.filter(q => q.modes.includes('indoor')).map(q => q.id)
  const before = indoor.slice(1)
  const quiz = serviceWith({
    history: {
      getAskedQuizIds: async () => [
        ...calls.filter(c => c.method === 'sendPoll').map(c => askedIn(c.options) as string).reverse(),
        ...before
      ]
    } as unknown as QuizHistory,
    store: makeFakeQuizStore()
  })

  const [first, second] = await Promise.all([quiz.postNext(new Date()), quiz.postNext(new Date())])
  assert.equal(first.id, indoor[0])
  assert.notEqual(second.id, first.id)
})

test('a failed post does not block the next one', async () => {
  historyError = new Error('database locked')
  const quiz = service()
  await assert.rejects(quiz.postNext(new Date()), /database locked/)
  historyError = undefined
  assert.ok(await quiz.postNext(new Date()))
})

const latest = (fields: Partial<LatestQuiz> = {}): LatestQuiz =>
  ({ messageId: 50, questionId: 'r1_01', postedAt: new Date(), answered: false, ...fields })

test('answer: replies to the poll in the topic, behind a spoiler, leaving the poll open', async () => {
  latestQuiz = latest()
  const answered = await service().answerLatest(new Date())

  assert.equal(answered?.id, 'r1_01')
  assert.deepEqual(calls.map(c => c.method), ['sendMessage'])
  const [answer] = calls
  assert.equal(answer.options.reply_to_message_id, 50)
  assert.equal(answer.options.message_thread_id, 7)
  assert.equal(answer.options.parse_mode, 'HTML')
  assert.match(answer.content as string, /^<b>Answer<\/b>\n<tg-spoiler>✅ /)
})

test('answer: "what is the signal?" questions answer with the signal photo', async () => {
  latestQuiz = latest({ questionId: 'sig_01_r' })
  await service().answerLatest(new Date())

  assert.deepEqual(calls.map(c => c.method), ['sendPhoto'])
  const [photo] = calls
  assert.ok(photo.content instanceof InputFile)
  assert.equal(photo.content.filename, '01-foul.png')
  assert.equal(photo.options.reply_to_message_id, 50)
  assert.equal(photo.options.has_spoiler, true)
  assert.equal(photo.options.parse_mode, 'HTML')
  assert.match(photo.options.caption as string, /^<b>Answer<\/b>\n<tg-spoiler>✅ /)
})

test('answer: skipped when already answered, none posted, or the question left the bank', async () => {
  for (const quiz of [latest({ answered: true }), undefined, latest({ questionId: 'removed_question' })]) {
    latestQuiz = quiz
    assert.equal(await service().answerLatest(new Date()), undefined)
  }
  assert.equal(calls.length, 0)
})

test('the database gets the poll as it is posted, then its answer, at the time it was given', async () => {
  const quiz = service()
  const posted = await quiz.postNext(new Date())
  const pollId = calls.find(c => c.method === 'sendPoll')?.messageId
  const answeredAt = new Date(Date.UTC(2026, 11, 10, 20))
  await quiz.answerLatest(answeredAt)

  assert.deepEqual(store.writes, [`post ${pollId} ${posted.id} poll-${pollId}`, `answer ${pollId} ${answeredAt.toISOString()}`])
})

test('a failed database write neither fails the post nor sends it again', async () => {
  const quiz = serviceWith({
    store: {
      recordPost: async () => { throw new Error('database locked') },
      recordAnswer: async () => { throw new Error('database locked') }
    }
  })
  const error = mock.method(console, 'error', () => undefined)
  try {
    assert.equal((await quiz.sendScheduled(new Date())).status, 'sent')
    assert.ok(await quiz.answerLatest(new Date()))
  } finally {
    error.mock.restore()
  }
  mock.timers.tick(10 * 60_000)
  await flush()
  assert.deepEqual(calls.map(c => c.method).filter(method => method === 'sendPoll').length, 1)
})

const DAY = 24 * 60 * 60 * 1000

test('arming: a passed answer time fires at once (catch-up)', async () => {
  latestQuiz = latest({ postedAt: new Date(Date.now() - 3 * DAY) })
  await service().armAnswer(new Date())
  mock.timers.tick(0)
  await flush()
  assert.deepEqual(calls.map(c => c.method), ['sendMessage'])
})

test('arming: a future answer time waits for it', async () => {
  const postedAt = new Date(Date.now() - 10 * 60_000) // answer due in 50 min
  latestQuiz = latest({ postedAt })
  await service().armAnswer(new Date())

  const delay = answerTimeFor(postedAt, RULES_QUIZ.answerDelayMinutes).getTime() - Date.now()
  assert.ok(delay > 0)
  mock.timers.tick(delay - 1000)
  await flush()
  assert.equal(calls.length, 0, 'not before the answer time')
  mock.timers.tick(2000)
  await flush()
  assert.deepEqual(calls.map(c => c.method), ['sendMessage'])
})

test('an answer that fails tells the admins, with the error', async () => {
  latestQuiz = latest({ postedAt: new Date(0) })
  await serviceWith({ publisher: { ...publisher, answer: async () => { throw new Error('Telegram is down') } } }).armAnswer(new Date())
  mock.timers.tick(0)
  await flush()

  assert.equal(alerts.length, 1)
  assert.ok(alerts[0].includes(QUIZ_PART_NAMES.quizAnswer) && alerts[0].includes('Telegram is down'))
})

test('arming: nothing when the latest poll is already answered, or the quiz is disabled', async () => {
  latestQuiz = latest({ answered: true, postedAt: new Date(0) })
  await service().armAnswer(new Date())
  latestQuiz = latest({ postedAt: new Date(0) })
  await service('winter', DISABLED).armAnswer(new Date())
  mock.timers.tick(0)
  await flush()
  assert.equal(calls.length, 0)
})

test('preview: the question, then its spoiler answer replying to the poll', async () => {
  const admin = { chatId: '-200' }
  await publisher.preview(admin, question('sig_01'))

  assert.deepEqual(calls.map(c => c.method), ['sendPhoto', 'sendPoll', 'sendMessage'])
  const [, poll, answer] = calls
  assert.ok(calls.every(c => c.chatId === admin.chatId))
  assert.equal(answer.options.reply_to_message_id, poll.messageId)
  assert.match(answer.content as string, /^<b>Answer<\/b>\n<tg-spoiler>✅ Foul/)
})

test('answer: no link preview card', async () => {
  latestQuiz = latest({ questionId: 'r9_01' })
  await service().answerLatest(new Date())
  assert.deepEqual(calls[0].options.link_preview_options, { is_disabled: true })
})

test('timer: a poll posted just before it fires is not answered early', async () => {
  const quiz = service()
  latestQuiz = latest({ messageId: 50, postedAt: new Date(Date.now() - 3 * DAY) })
  await quiz.armAnswer(new Date())

  latestQuiz = latest({ messageId: 60, postedAt: new Date() }) // /quiz_post landed first
  mock.timers.tick(0)
  await flush()
  assert.equal(calls.length, 0)
})

test('/quiz_answer still answers the newest poll', async () => {
  latestQuiz = latest({ messageId: 60 })
  assert.ok(await service().answerLatest(new Date()))
  assert.equal(calls[0].options.reply_to_message_id, 60)
})

test('posting arms the answer from the post itself, before search can see the new poll', async () => {
  latestQuiz = undefined // search has not indexed the poll yet
  const quiz = service()
  const posted = await quiz.postNext(new Date())
  const quizMessageId = calls.find(c => c.method === 'sendPoll')?.messageId
  assert.ok(quizMessageId)

  latestQuiz = latest({ messageId: quizMessageId, questionId: posted.id }) // indexed by answer time
  calls = []
  mock.timers.tick(59 * 60_000)
  await flush()
  assert.equal(calls.length, 0, 'not before the delay')
  mock.timers.tick(60_000)
  await flush()
  assert.equal(calls.length, 1)
  assert.equal(calls[0].options.reply_to_message_id, quizMessageId)
})

test('/quiz_answer right after /quiz_post answers the new poll, before search can see it', async () => {
  const quiz = service()
  const posted = await quiz.postNext(new Date())
  const quizMessageId = calls.find(c => c.method === 'sendPoll')?.messageId

  // Search lags: the newest poll it sees is an older /quiz_preview preview, answered with it
  latestQuiz = latest({ messageId: 10, answered: true })
  calls = []
  const answered = await quiz.answerLatest(new Date())

  assert.equal(answered?.id, posted.id)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].options.reply_to_message_id, quizMessageId)
})

test('an answered poll is not answered again, even before search sees the answer', async () => {
  const quiz = service()
  const posted = await quiz.postNext(new Date())
  const quizMessageId = calls.find(c => c.method === 'sendPoll')?.messageId
  assert.ok(await quiz.answerLatest(new Date()))

  latestQuiz = latest({ messageId: quizMessageId, questionId: posted.id }) // search: no answer yet
  calls = []
  assert.equal(await quiz.answerLatest(new Date()), undefined)
  mock.timers.tick(60 * 60_000) // the timer then fires
  await flush()
  assert.equal(calls.length, 0)
})

test('a posted quiz has its answer due after the delay, until it is answered', async () => {
  const quiz = service()
  const before = new Date()
  const posted = await quiz.postNext(new Date())

  const due = quiz.answerDue()
  assert.equal(due?.questionId, posted.id)
  assert.ok(due.at >= answerTimeFor(before, RULES_QUIZ.answerDelayMinutes))
  await quiz.answerLatest(new Date())
  assert.equal(quiz.answerDue(), undefined)
})

test('the answer is no longer due once its timer fired', async () => {
  const quiz = service()
  await quiz.postNext(new Date())

  mock.timers.tick(RULES_QUIZ.answerDelayMinutes * 60_000)
  await flush()
  assert.equal(quiz.answerDue(), undefined)
})

test('with the database as history, a restart before the answer still answers once', async () => {
  const stored = quizPosts(await migratedDatabase())
  const start = () => serviceWith({ history: stored, store: stored })
  const answers = () => calls.filter(c => c.method !== 'sendPoll' && c.options.reply_to_message_id !== undefined).length

  const beforeRestart = start()
  await beforeRestart.postNext(new Date(Date.now() - 3 * DAY))
  beforeRestart.stop()

  for (const restarted of [start(), start()]) {
    await restarted.armAnswer(new Date())
    mock.timers.tick(0)
    for (let i = 0; i < 5; i++) await flush()
    restarted.stop()
  }
  assert.equal(answers(), 1)
})
