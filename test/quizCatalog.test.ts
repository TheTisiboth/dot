import './helpers/testEnv'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { quizBank, seedQuizQuestions } from '#adapters/db/quizBank'
import { quizFlags } from '#adapters/db/quizFlags'
import { quizPosts } from '#adapters/db/quizPosts'
import { quizCatalog } from '#quiz/application/catalog'
import { type BankQuestion } from '#quiz/domain/question'
import { QUIZ_QUESTIONS } from '#quiz/data'
import { makeFakeQuizBank, makeFakeQuizFlags } from './fakes/rulesQuiz'
import { migratedDatabase } from './helpers/database'
import { at } from './fixtures/dates'

const CHAT = { chatId: '-100777' }
const [FIRST, SECOND, THIRD] = QUIZ_QUESTIONS as [BankQuestion, BankQuestion, BankQuestion]

const build = async (bank: BankQuestion[] = QUIZ_QUESTIONS, flags = makeFakeQuizFlags()) => {
  const store = quizPosts(await migratedDatabase())
  await store.importPosts(CHAT, [
    { messageId: 1, questionId: FIRST.id, postedAt: at(2027, 5, 1, 18, 0) },
    { messageId: 2, questionId: SECOND.id, postedAt: at(2027, 5, 3, 18, 0) },
    { messageId: 3, questionId: FIRST.id, postedAt: at(2027, 5, 5, 18, 0) }
  ])
  return quizCatalog({ bank: makeFakeQuizBank(bank), store, flags, chat: CHAT })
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

test('an archived question is listed as such', async () => {
  const database = await migratedDatabase()
  await seedQuizQuestions(database, [FIRST, SECOND])
  await database.quizQuestion.update({ where: { id: FIRST.id }, data: { archived: true } })

  const { questions } = await quizCatalog({ bank: quizBank(database), store: quizPosts(database), flags: quizFlags(database), chat: CHAT }).list()

  assert.deepEqual(new Map(questions.map(({ id, archived }) => [id, archived])), new Map([[FIRST.id, true], [SECOND.id, false]]))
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

test('with flagging off, the catalog says so and shows no flag', async () => {
  const database = await migratedDatabase()
  const catalog = quizCatalog({ bank: makeFakeQuizBank(QUIZ_QUESTIONS), store: quizPosts(database), flags: undefined, chat: CHAT })

  const { flagging, questions } = await catalog.list()
  assert.equal(flagging, false)
  assert.ok(questions.every(({ flags }) => flags === 0))
  assert.deepEqual((await catalog.question(FIRST.id))?.flags, [])
  assert.equal((await (await build()).list()).flagging, true)
})

test('a question counts the people who flagged it, and its page lists their reasons, newest first, not who they are', async () => {
  const flags = makeFakeQuizFlags()
  await flags.record({ questionId: FIRST.id, reason: 'typo', flaggedAt: at(2027, 5, 1, 20, 0) }, '11')
  await flags.record({ questionId: FIRST.id, reason: 'unclear', flaggedAt: at(2027, 5, 2, 20, 0) }, '12')
  await flags.record({ questionId: SECOND.id, reason: 'other', flaggedAt: at(2027, 5, 3, 20, 0) }, '11')
  const catalog = await build(QUIZ_QUESTIONS, flags)

  const counts = new Map((await catalog.list()).questions.map(question => [question.id, question.flags]))
  assert.deepEqual([FIRST, SECOND, THIRD].map(({ id }) => counts.get(id)), [2, 1, 0])
  assert.deepEqual((await catalog.question(FIRST.id))?.flags, [
    { reason: 'unclear', flaggedAt: at(2027, 5, 2, 20, 0) },
    { reason: 'typo', flaggedAt: at(2027, 5, 1, 20, 0) }
  ])
})

test('the latest poll comes with its question\'s text and whether its answer went out; none before the first poll', async () => {
  const catalog = await build()
  assert.deepEqual(await catalog.latest(), { questionId: FIRST.id, question: FIRST.question, askedAt: at(2027, 5, 5, 18, 0), answered: false, votes: null })

  const store = quizPosts(await migratedDatabase())
  const empty = quizCatalog({ bank: makeFakeQuizBank(), store, flags: undefined, chat: CHAT })
  assert.equal(await empty.latest(), undefined)
  await store.recordPost(CHAT, { messageId: 9, questionId: 'gone', postedAt: at(2027, 5, 7, 18, 0), pollId: 'p9' })
  await store.recordAnswer(CHAT, 9, at(2027, 5, 7, 19, 0))
  await store.recordVotes({ pollId: 'p9', voters: 21, correct: 13 })
  assert.deepEqual(await empty.latest(), { questionId: 'gone', question: null, askedAt: at(2027, 5, 7, 18, 0), answered: true, votes: { voters: 21, correct: 13 } })
})

test('the progress counts the polls that got a vote, not those without one nor those from before votes were kept', async () => {
  const store = quizPosts(await migratedDatabase())
  await store.recordPost(CHAT, { messageId: 1, questionId: FIRST.id, postedAt: at(2027, 5, 1, 18, 0) })
  await store.recordPost(CHAT, { messageId: 2, questionId: SECOND.id, postedAt: at(2027, 5, 3, 18, 0), pollId: 'p2' })
  await store.recordPost(CHAT, { messageId: 3, questionId: THIRD.id, postedAt: at(2027, 5, 5, 18, 0), pollId: 'p3' })
  await store.recordVotes({ pollId: 'p2', voters: 4, correct: 1 })
  // Someone voted, then took the vote back
  await store.recordVotes({ pollId: 'p3', voters: 0, correct: 0 })

  const { quizzes, recent } = await quizCatalog({ bank: makeFakeQuizBank(), store, flags: undefined, chat: CHAT }).progress()

  assert.deepEqual(quizzes.map(({ questionId, askedAt, voters, correct }) => ({ questionId, askedAt, voters, correct })), [{ questionId: SECOND.id, askedAt: at(2027, 5, 3, 18, 0), voters: 4, correct: 1 }])
  assert.deepEqual(recent, { rate: 0.25, quizzes: 1 })
})

test('an id the bank lacks is no question', async () => {
  assert.equal(await (await build()).question('nope'), undefined)
})
