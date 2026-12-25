import '#test/helpers/testEnv'
import { mock, test } from 'node:test'
import assert from 'node:assert/strict'
import { routeCommands } from '#adapters/commands/registry'
import { answerButtons, tournamentAnswerButtons } from '#adapters/commands/tournamentAnswers'
import { senderFor } from '#adapters/telegram/sender'
import { type Tournaments } from '#tournament/application/tournaments'
import { makeFakeBot } from '#test/fakes/bot'

const PANEL = new URL('https://panel.example')
const POST = { chatId: -500, topicId: 24, messageId: 5 }
const LIVE = { tournamentId: 7, html: '', totals: { in: 9, maybe: 4, out: 6 } }

const dataOf = () => (answerButtons(LIVE, PANEL)?.inline_keyboard.flat() ?? []).flatMap(button => 'callback_data' in button ? [button.callback_data] : [])

const build = (answer: Awaited<ReturnType<Tournaments['answerFromChat']>>) => {
  mock.method(console, 'log', () => {})
  const bot = makeFakeBot()
  const saved: unknown[] = []
  const answerFromChat: Tournaments['answerFromChat'] = async (id, availability, member) => { saved.push([id, availability, member]); return answer }
  routeCommands(bot, [], '-200', senderFor(bot.api), [tournamentAnswerButtons({ answerFromChat })])
  return { bot, saved }
}

test('a live post has a button for each answer with how many gave it, and one to its page; a deleted one has none', () => {
  const buttons = answerButtons(LIVE, PANEL)?.inline_keyboard.flat() ?? []

  assert.deepEqual(buttons.map(({ text }) => /\d+$/.exec(text)?.[0]), ['9', '4', '6', undefined])
  assert.ok(buttons.some(button => 'url' in button && button.url === 'https://panel.example/tournaments/7'))
  assert.equal(answerButtons({ ...LIVE, totals: undefined }, PANEL), undefined)
})

test('each button saves its own answer under the name of who tapped, confirmed to them alone, leaving no message', async () => {
  const { bot, saved } = build({ name: 'A & B', url: PANEL, matching: 'fmp' })

  for (const data of dataOf()) await bot.tap(data, { ...POST, userId: 11 })

  assert.deepEqual(saved, ['in', 'maybe', 'out'].map(availability => [7, availability, { telegramId: '11', name: 'Player' }]))
  assert.equal(bot.toasts.length, 3)
  for (const toast of bot.toasts) assert.ok(toast.includes('A & B'))
  assert.equal(bot.acknowledged.length, 3)
  assert.deepEqual([bot.whispers, bot.sent], [[], []])
})

test('who may play and never said FMP or MMP gets the way to the panel; who cannot join does not', async () => {
  const url = new URL('/tournaments/7', PANEL)
  const { bot } = build({ name: 'Cup', url, matching: null })

  for (const data of dataOf()) await bot.tap(data, POST)

  assert.deepEqual(bot.whispers.map(({ markup }) => JSON.stringify(markup)?.includes(url.href) ?? false), [true, true])
  assert.equal(bot.toasts.length, 1)
  assert.equal(bot.acknowledged.length, 3)
})

test('a refused answer says why, and an unknown button does nothing', async () => {
  const { bot, saved } = build({ refused: 'this tournament is over' })
  await bot.tap(dataOf()[0] ?? '', POST)
  assert.match(bot.toasts[0] ?? '', /over/)

  await bot.tap('tournament_answer:7:toString', POST)

  assert.equal(saved.length, 1)
  assert.equal(bot.acknowledged.length, 2)
})

test('a confirmation is cut to what Telegram takes', async () => {
  const { bot } = build({ name: 'x'.repeat(300), url: PANEL, matching: 'mmp' })

  await bot.tap(dataOf()[0] ?? '', POST)

  assert.equal(bot.toasts[0]?.length, 200)
})
