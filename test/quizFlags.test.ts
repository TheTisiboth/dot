import '#test/helpers/testEnv'
import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { flagButtons, quizFlagButtons } from '#adapters/commands/quizFlags'
import { routeCommands } from '#adapters/commands/registry'
import { quizBank, seedQuizQuestions } from '#adapters/db/quizBank'
import { quizChanges } from '#adapters/db/quizChanges'
import { quizFlags } from '#adapters/db/quizFlags'
import { senderFor } from '#adapters/telegram/sender'
import { quizPublisher } from '#quiz/application/publisher'
import { QUIZ_QUESTIONS } from '#quiz/data/index'
import { type FlagReason } from '#quiz/domain/flag'
import { type BankQuestion } from '#quiz/domain/question'
import { type QuizFlagStore } from '#quiz/ports'
import { makeFakeBot } from '#test/fakes/bot'
import { migratedDatabase } from '#test/helpers/database'

const [FIRST, SECOND] = QUIZ_QUESTIONS as [BankQuestion, BankQuestion]
const RULES_CHAT = { chatId: -777, topicId: 9 }
const POLL = { ...RULES_CHAT, messageId: 5 }
// The bot's answer to a tap on the poll, which only the person who tapped sees
const ASKED = { ...RULES_CHAT, messageId: 0, ephemeralId: 31 }
const PANEL = new URL('https://panel.example')
const FLAG_REASONS: FlagReason[] = ['wrongAnswer', 'unclear', 'typo', 'other']
const AT = new Date(2027, 5, 1)

type Keyboard = { inline_keyboard: Array<Array<{ callback_data?: string; url?: string }>> } | undefined
const buttonsOf = (markup: unknown) => (markup as Keyboard)?.inline_keyboard.flat() ?? []
const dataOf = (markup: unknown) => buttonsOf(markup).flatMap(({ callback_data }) => callback_data ?? [])

const build = async ({ panelUrl, failing = false }: { panelUrl?: URL; failing?: boolean } = {}) => {
  mock.method(console, 'log', () => {})
  const database = await migratedDatabase()
  await seedQuizQuestions(database, [FIRST, SECOND])
  const store = quizFlags(database)
  const bank = quizBank(database)
  const broken: QuizFlagStore = { ...store, record: async () => { throw new Error('disk full') } }
  const bot = makeFakeBot()
  routeCommands(bot, [], '-200', senderFor(bot.api), [quizFlagButtons({ bank, store: failing ? broken : store, panelUrl })])
  const people = async () => await database.quizFlag.findMany({ orderBy: { telegramId: 'asc' } })
  return { database, store, bot, people }
}

/** The data of the poll's flag button, then of each reason it leads to. */
const reasonsFor = async (bot: ReturnType<typeof makeFakeBot>, questionId: string, userId = 1) => {
  const [flag = ''] = dataOf(flagButtons(questionId))
  await bot.tap(flag, { ...POLL, userId })
  return dataOf(bot.whispers.at(-1)?.markup)
}

test('each poll carries a button that flags its own question, within Telegram\'s 64 bytes of button data', async () => {
  const bot = makeFakeBot()
  await quizPublisher(senderFor(bot.api), flagButtons).post({ chatId: '-777' }, FIRST)

  const poll = bot.sent.find(({ kind }) => kind === 'poll')
  assert.deepEqual(poll?.options.reply_markup, flagButtons(FIRST.id))
  assert.notDeepEqual(flagButtons(FIRST.id), flagButtons(SECOND.id))
  for (const { id } of QUIZ_QUESTIONS) {
    for (const data of [...dataOf(flagButtons(id)), ...FLAG_REASONS.map(reason => `${dataOf(flagButtons(id))[0]}:${reason}`)]) assert.ok(Buffer.byteLength(data) <= 64, data)
  }
})

test('a tap on the flag asks that person why, and the reason they pick is recorded; the chat gets nothing', async () => {
  const { bot, people } = await build()

  const reasons = await reasonsFor(bot, FIRST.id, 11)
  assert.equal(reasons.length, FLAG_REASONS.length)
  assert.equal((await people()).length, 0)

  await bot.tap(reasons.find(data => data.endsWith('unclear')) ?? '', { ...ASKED, userId: 11 })

  assert.deepEqual((await people()).map(({ questionId, telegramId, reason }) => ({ questionId, telegramId, reason })), [{ questionId: FIRST.id, telegramId: '11', reason: 'unclear' }])
  // The thanks replace the question why, and its buttons
  assert.deepEqual(bot.whispers.map(({ to }) => to), ['tap', ASKED.ephemeralId])
  assert.deepEqual(dataOf(bot.whispers.at(-1)?.markup), [])
  assert.deepEqual(bot.sent, [])
  assert.deepEqual(bot.buttonEdits, [])
})

test('every reason on offer can be recorded', async () => {
  const { bot, people } = await build()
  const recorded: string[] = []

  for (const data of await reasonsFor(bot, FIRST.id)) {
    await bot.tap(data, ASKED)
    recorded.push(...(await people()).map(({ reason }) => reason))
  }

  assert.deepEqual(new Set(recorded), new Set(FLAG_REASONS))
  assert.equal(recorded.length, FLAG_REASONS.length)
})

test('a person counts once per question: flagging again replaces the reason, someone else\'s adds up', async () => {
  const { bot, people } = await build()
  const [wrong = '', unclear = ''] = await reasonsFor(bot, FIRST.id)

  await bot.tap(wrong, { ...ASKED, userId: 11 })
  await bot.tap(unclear, { ...ASKED, userId: 11 })
  await bot.tap(wrong, { ...ASKED, userId: 12 })

  assert.deepEqual((await people()).map(({ telegramId, reason }) => [telegramId, reason]), [['11', 'unclear'], ['12', 'wrongAnswer']])
})

test('with the panel on, the thanks link to the question there; without it, to nothing', async () => {
  for (const [panelUrl, links] of [[PANEL, [`${PANEL.href}quiz/${FIRST.id}`]], [undefined, []]] as const) {
    const { bot } = await build({ panelUrl })
    const [reason = ''] = await reasonsFor(bot, FIRST.id)
    await bot.tap(reason, ASKED)
    assert.deepEqual(buttonsOf(bot.whispers.at(-1)?.markup).flatMap(({ url }) => url ?? []), links)
  }
})

test('a question the bank lacks, or a reason that does not exist, records nothing', async () => {
  const { bot, people } = await build()

  await bot.tap('quiz_flag:gone:unclear', ASKED)
  assert.equal(bot.whispers.length, 1)
  for (const reason of ['nope', 'toString', '']) await bot.tap(`quiz_flag:${FIRST.id}:${reason}`, ASKED)

  assert.deepEqual(await people(), [])
})

test('a flag that cannot be recorded is told to the person who tapped only, without the cause', async () => {
  const errors = mock.method(console, 'error', () => {})
  const { bot } = await build({ failing: true })
  const [reason = ''] = await reasonsFor(bot, FIRST.id)

  await bot.tap(reason, ASKED)

  assert.equal(bot.whispers.length, 2)
  assert.equal(bot.whispers.at(-1)?.text.includes('disk full'), false)
  assert.deepEqual(bot.sent, [])
  assert.equal(errors.mock.calls.filter(({ arguments: [line] }) => String(line).includes('disk full')).length, 1)
  errors.mock.restore()
})

test('a change to a question drops its flags, and no other\'s; a stale change drops none', async () => {
  for (const change of [{ kind: 'update', question: { ...FIRST, answer: 'Fixed' } }, { kind: 'archive', id: FIRST.id }] as const) {
    const { database, store } = await build()
    for (const { id } of [FIRST, SECOND]) await store.record({ questionId: id, reason: 'wrongAnswer', flaggedAt: AT }, '11')
    const flagged = async () => new Set((await store.flags()).map(({ questionId }) => questionId))

    assert.ok('refused' in await quizChanges(database).apply({ ...change, baseVersion: 7 }))
    assert.deepEqual(await flagged(), new Set([FIRST.id, SECOND.id]))

    assert.ok('before' in await quizChanges(database).apply({ ...change, baseVersion: 1 }))
    assert.deepEqual(await flagged(), new Set([SECOND.id]))
  }
})

test('the panel gets each flag\'s reason and time, never who made it', async () => {
  const { store } = await build()
  await store.record({ questionId: FIRST.id, reason: 'typo', flaggedAt: AT }, '11')

  assert.deepEqual(await store.flags(), [{ questionId: FIRST.id, reason: 'typo', flaggedAt: AT }])
})
