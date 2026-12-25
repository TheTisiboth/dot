import '#test/helpers/testEnv'
import { afterEach, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import { type Api, GrammyError } from 'grammy'
import type { InlineKeyboardMarkup, Poll } from 'grammy/types'
import { quizVotesCommand } from '#adapters/commands/quiz'
import { flagButtons } from '#adapters/commands/quizFlags'
import { routeCommands } from '#adapters/commands/registry'
import { quizPosts } from '#adapters/db/quizPosts'
import { pollVotesOf, votesReader } from '#adapters/telegram/polls'
import { senderFor } from '#adapters/telegram/sender'
import { READ_INTERVAL_MS, votesRecovery } from '#quiz/application/recoverVotes'
import { recordVotes } from '#quiz/application/votes'
import { QUIZ_QUESTIONS } from '#quiz/data/index'
import { makeFakeBot } from '#test/fakes/bot'
import { makeFakeRulesQuiz } from '#test/fakes/rulesQuiz'
import { advance, startAt } from '#test/helpers/clock'
import { migratedDatabase } from '#test/helpers/database'

afterEach(() => { mock.timers.reset() })

const RULES = { chatId: '-400', threadId: 7 }
const POLL_ID = '5432'

const poll = (votes: number[], fields: Partial<Poll> = {}): Poll => ({
  id: POLL_ID, question: 'Q?', options: votes.map((voter_count, at) => ({ persistent_id: String(at), text: String(at), voter_count })), total_voter_count: votes.reduce((sum, count) => sum + count, 0),
  is_closed: false, is_anonymous: true, type: 'quiz', allows_multiple_answers: false, allows_revoting: false, members_only: false, correct_option_ids: [1], ...fields
})

test('a quiz poll maps to its voters and those who picked the right option; a poll without right options is ignored', () => {
  assert.deepEqual(pollVotesOf(poll([3, 13, 5])), { pollId: POLL_ID, voters: 21, correct: 13 })
  assert.equal(pollVotesOf(poll([3, 13, 5], { type: 'regular', correct_option_ids: undefined })), undefined)
})

test('each vote replaces the poll\'s count, and the votes of a poll that is no quiz post are not kept', async () => {
  const database = await migratedDatabase()
  const store = quizPosts(database)
  await store.recordPost(RULES, { messageId: 10, questionId: 'r1_01', postedAt: new Date(Date.UTC(2026, 11, 1)), pollId: 'older' })
  await store.recordPost(RULES, { messageId: 20, questionId: 'r1_02', postedAt: new Date(Date.UTC(2026, 11, 8)), pollId: POLL_ID })
  const vote = async (...votes: number[]) => { const tally = pollVotesOf(poll(votes)); if (tally) await recordVotes(store, tally) }

  await vote(0, 1, 0)
  await vote(2, 1, 0)
  await recordVotes(store, { pollId: 'practice', voters: 9, correct: 9 })

  assert.deepEqual((await store.posts(RULES)).map(({ messageId, votes }) => [messageId, votes]), [[20, { voters: 3, correct: 1 }], [10, undefined]])
})

test('votes that cannot be written are logged, never thrown', async () => {
  const errors = mock.method(console, 'error', () => {})
  await recordVotes({ recordVotes: async () => { throw new Error('database locked') } }, { pollId: POLL_ID, voters: 1, correct: 1 })
  assert.ok(errors.mock.callCount() > 0)
})

const ADMIN = { chatId: -200 }
const postedOn = (messageId: number) => new Date(Date.UTC(2026, 10, messageId))

/** The rules chat as Telegram holds it: each message's votes, and the buttons under it. Like Telegram, it refuses an edit that changes nothing. */
const makeFakeRulesChat = (votes: Record<number, number[]>) => {
  const buttons = new Map<number, InlineKeyboardMarkup | undefined>()
  const editedAt: number[] = []
  const refused = (description: string) => new GrammyError(description, { ok: false, error_code: 400, description }, 'editMessageReplyMarkup', {})
  const editMessageReplyMarkup = async (chatId: string, messageId: number, { reply_markup: markup }: { reply_markup?: InlineKeyboardMarkup } = {}) => {
    editedAt.push(Date.now())
    assert.equal(chatId, RULES.chatId)
    if (!(messageId in votes)) throw refused('Bad Request: message to edit not found')
    if (JSON.stringify(markup) === JSON.stringify(buttons.get(messageId))) throw refused('Bad Request: message is not modified: specified new message content and reply markup are exactly the same')
    buttons.set(messageId, markup)
    return { message_id: messageId, poll: poll(votes[messageId], { id: `p${messageId}` }) }
  }
  // The library boundary: the fake implements only the edit
  return { api: { editMessageReplyMarkup } as unknown as Api, votes, buttons, editedAt }
}

/** /quiz_votes over the polls of `votes`, plus `deleted` ones, all from before the bot kept votes; message n holds question n. */
const buildRecovery = async (votes: Record<number, number[]>, { deleted = [] }: { deleted?: number[] } = {}) => {
  mock.method(console, 'log', () => {})
  mock.method(console, 'error', () => {})
  const store = quizPosts(await migratedDatabase())
  for (const messageId of [...Object.keys(votes).map(Number), ...deleted]) {
    await store.recordPost(RULES, { messageId, questionId: QUIZ_QUESTIONS[messageId].id, postedAt: postedOn(messageId) })
  }
  const telegram = makeFakeRulesChat(votes)
  const bot = makeFakeBot()
  const recoverVotes = votesRecovery({ chat: RULES, store, readVotes: votesReader(telegram.api), buttonsOf: flagButtons })
  routeCommands(bot, [quizVotesCommand(makeFakeRulesQuiz(), recoverVotes)], String(ADMIN.chatId), senderFor(bot.api))
  const stored = async () => Object.fromEntries((await store.posts(RULES)).map(({ messageId, votes }) => [messageId, votes && [votes.voters, votes.correct]]))

  /** Types the command and lets time pass until it ends; resolves to its last reply. */
  const run = async (command: string, chat = ADMIN) => {
    startAt(new Date(Date.UTC(2026, 11, 15)))
    let running = true
    const done = bot.command(command, chat).finally(() => { running = false })
    while (running) await advance(READ_INTERVAL_MS)
    await done
    mock.timers.reset()
    return bot.sent.at(-1)?.text ?? ''
  }
  return { store, telegram, bot, stored, run }
}

test('/quiz_votes reads the newest poll without votes only, and says what it read', async () => {
  const { telegram, stored, run } = await buildRecovery({ 1: [1, 1], 2: [4, 17, 2] })

  const reply = await run('/quiz_votes')

  assert.deepEqual(await stored(), { 1: undefined, 2: [23, 17] })
  assert.deepEqual([...telegram.buttons], [[2, flagButtons(QUIZ_QUESTIONS[2].id)]])
  for (const read of [QUIZ_QUESTIONS[2].question, '23', '17']) assert.ok(reply.includes(read), read)
})

test('/quiz_votes outside the admin chat touches no poll', async () => {
  const { telegram, run } = await buildRecovery({ 1: [1, 1] })
  await run('/quiz_votes all', { chatId: 555 })
  assert.deepEqual(telegram.editedAt, [])
})

test('a vote cast after the recovery replaces the recovered ones', async () => {
  const { store, stored, run } = await buildRecovery({ 1: [4, 17] })
  await run('/quiz_votes')

  await recordVotes(store, { pollId: 'p1', voters: 22, correct: 18 })

  assert.deepEqual(await stored(), { 1: [22, 18] })
})

test('/quiz_votes all reads every other poll, spaced out, counting one that fails without stopping there', async () => {
  const { telegram, stored, run } = await buildRecovery({ 1: [3, 1], 2: [0, 0], 4: [1, 5] }, { deleted: [3] })
  await run('/quiz_votes')
  telegram.editedAt.length = 0

  const reply = await run('/quiz_votes all')

  assert.deepEqual(await stored(), { 1: [4, 1], 2: [0, 0], 3: undefined, 4: [6, 5] })
  assert.equal(telegram.editedAt.length, 3)
  telegram.editedAt.reduce((previous, at) => { assert.ok(at - previous >= READ_INTERVAL_MS); return at })
  assert.match(reply, /2 of 3/)
  assert.match(reply, /Failed: 1/)
})

test('run again, /quiz_votes all tries only the polls still without votes, and has nothing to do once there are none', async () => {
  const { telegram, stored, run } = await buildRecovery({ 1: [3, 1], 2: [2, 2] }, { deleted: [3] })
  await run('/quiz_votes all')
  telegram.editedAt.length = 0
  telegram.votes[3] = [0, 9]

  await run('/quiz_votes all')
  assert.equal(telegram.editedAt.length, 1)
  assert.deepEqual(await stored(), { 1: [4, 1], 2: [4, 2], 3: [9, 9] })

  for (const command of ['/quiz_votes all', '/quiz_votes']) await run(command)
  assert.equal(telegram.editedAt.length, 1)
})

test('a poll that already has the flag button is read too, and keeps that button', async () => {
  const { telegram, stored, run } = await buildRecovery({ 1: [4, 17] })
  const button = flagButtons(QUIZ_QUESTIONS[1].id)
  telegram.buttons.set(1, button)

  await run('/quiz_votes')

  assert.deepEqual(await stored(), { 1: [21, 17] })
  assert.deepEqual(telegram.buttons.get(1), button)
})

test('a poll whose right option Telegram leaves out is a failure, and stores nothing', async () => {
  const api = { editMessageReplyMarkup: async () => ({ message_id: 1, poll: poll([1, 2], { correct_option_ids: undefined }) }) } as unknown as Api
  await assert.rejects(votesReader(api)(RULES, 1, flagButtons('r1_01')))
})
