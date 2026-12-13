import './helpers/testEnv'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { quizBank, seedQuizQuestions } from '#adapters/db/quizBank'
import { quizPosts } from '#adapters/db/quizPosts'
import { quizCatalog } from '#quiz/application/catalog'
import { roundProgress } from '#quiz/domain/picker'
import { type BankQuestion } from '#quiz/domain/question'
import { QUIZ_QUESTIONS } from '#quiz/data'
import { makeFakeQuizBank } from './fakes/rulesQuiz'
import { migratedDatabase } from './helpers/database'
import { at } from './fixtures/dates'

const CHAT = { chatId: '-100777' }
const [FIRST, SECOND, THIRD] = QUIZ_QUESTIONS as [BankQuestion, BankQuestion, BankQuestion]

const build = async (bank: BankQuestion[] = QUIZ_QUESTIONS) => {
  const store = quizPosts(await migratedDatabase())
  await store.importPosts(CHAT, [
    { messageId: 1, questionId: FIRST.id, postedAt: at(2027, 5, 1, 18, 0) },
    { messageId: 2, questionId: SECOND.id, postedAt: at(2027, 5, 3, 18, 0) },
    { messageId: 3, questionId: FIRST.id, postedAt: at(2027, 5, 5, 18, 0) }
  ])
  return quizCatalog({ bank: makeFakeQuizBank(bank), store, chat: CHAT })
}

test('each question counts its asks in the quiz history, with the last time it was asked', async () => {
  const { questions } = await (await build()).list()

  const first = questions.find(({ id }) => id === FIRST.id)
  const third = questions.find(({ id }) => id === THIRD.id)
  assert.equal(questions.length, QUIZ_QUESTIONS.length)
  assert.equal(first?.asked, 2)
  assert.deepEqual(first?.lastAskedAt, at(2027, 5, 5, 18, 0))
  assert.equal(third?.asked, 0)
  assert.equal(third?.lastAskedAt, null)
})

test('an archived question is listed as such, and left out of the rounds', async () => {
  const database = await migratedDatabase()
  await seedQuizQuestions(database, [FIRST, SECOND])
  await database.quizQuestion.update({ where: { id: FIRST.id }, data: { archived: true } })

  const { questions, rounds } = await quizCatalog({ bank: quizBank(database), store: quizPosts(database), chat: CHAT }).list()

  assert.deepEqual(new Map(questions.map(({ id, archived }) => [id, archived])), new Map([[FIRST.id, true], [SECOND.id, false]]))
  assert.equal(rounds.find(({ mode }) => mode === SECOND.modes[0])?.total, 1)
})

test('a round ends once every question of the mode was asked; the next one counts from zero', () => {
  const bank = [FIRST, SECOND].map(question => ({ ...question, modes: ['outdoor' as const] }))

  assert.deepEqual(roundProgress(bank, 'outdoor', [FIRST.id]), { mode: 'outdoor', round: 1, asked: 1, total: 2 })
  assert.deepEqual(roundProgress(bank, 'outdoor', [SECOND.id, FIRST.id]), { mode: 'outdoor', round: 2, asked: 0, total: 2 })
  assert.deepEqual(roundProgress(bank, 'indoor', [FIRST.id]), { mode: 'indoor', round: 1, asked: 0, total: 0 })
})

test('a question shows as the bot posts it: poll with its options, the answer, and when it was asked', async () => {
  const question = await (await build()).question(FIRST.id)

  assert.ok(question)
  assert.ok(question.poll.includes(FIRST.question) || question.intro?.includes(FIRST.question))
  assert.equal(question.options[question.correctOptionId], FIRST.answer)
  assert.equal(question.options.length, FIRST.wrong.length + 1)
  assert.ok(question.answerHtml.includes('tg-spoiler'))
  assert.deepEqual(question.askedAt, [at(2027, 5, 5, 18, 0), at(2027, 5, 1, 18, 0)])
})

test('an id the bank lacks is no question', async () => {
  assert.equal(await (await build()).question('nope'), undefined)
})
