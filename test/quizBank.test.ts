import './helpers/testEnv'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { quizBank, seedQuizQuestions, syncQuizQuestions } from '#adapters/db/quizBank'
import { QUIZ_QUESTIONS } from '#quiz/data'
import { migratedDatabase } from './helpers/database'

// Code-unit order, as SQLite sorts text: localeCompare would order underscores and digits differently
const byId = <Q extends { id: string }>(questions: Q[]): Q[] => [...questions].sort((a, b) => a.id < b.id ? -1 : 1)

test('the seed fills an empty bank with every fixture question, unchanged', async () => {
  const database = await migratedDatabase()

  assert.equal(await seedQuizQuestions(database, QUIZ_QUESTIONS), QUIZ_QUESTIONS.length)

  assert.deepEqual(await quizBank(database).asked(), byId(QUIZ_QUESTIONS.filter(q => !q.skip)))
})

test('a second seed inserts nothing and keeps what was edited in the database', async () => {
  const database = await migratedDatabase()
  await seedQuizQuestions(database, QUIZ_QUESTIONS)
  const [first] = QUIZ_QUESTIONS
  await database.quizQuestion.update({ where: { id: first.id }, data: { answer: 'Edited' } })

  assert.equal(await seedQuizQuestions(database, QUIZ_QUESTIONS), 0)

  assert.equal((await quizBank(database).find(first.id))?.answer, 'Edited')
})

test('the sync writes the fixture over its rows, inserts new questions and keeps the others', async () => {
  const database = await migratedDatabase()
  await seedQuizQuestions(database, QUIZ_QUESTIONS)
  const [first, second] = QUIZ_QUESTIONS
  await database.quizQuestion.update({ where: { id: first.id }, data: { answer: 'Edited' } })
  const added = { ...second, id: 'new_01' }

  assert.equal(await syncQuizQuestions(database, [first, added]), 2)

  const bank = quizBank(database)
  assert.deepEqual(await bank.find(first.id), first)
  assert.deepEqual(await bank.find(added.id), added)
  assert.equal(await database.quizQuestion.count(), QUIZ_QUESTIONS.length + 1)
})

test('an unknown id finds no question', async () => {
  const database = await migratedDatabase()
  await seedQuizQuestions(database, QUIZ_QUESTIONS)

  assert.equal(await quizBank(database).find('missing'), undefined)
})

test('a question edited by hand into a malformed shape is refused rather than posted', async () => {
  const database = await migratedDatabase()
  await seedQuizQuestions(database, QUIZ_QUESTIONS)
  const [first, second] = QUIZ_QUESTIONS
  await database.quizQuestion.update({ where: { id: first.id }, data: { modes: [] } })
  await database.$executeRaw`UPDATE QuizQuestion SET difficulty = 'extreme' WHERE id = ${second.id}`

  await assert.rejects(quizBank(database).find(first.id))
  await assert.rejects(quizBank(database).find(second.id))
})

test('a skipped question is never asked, but still found for a quiz posted before', async () => {
  const database = await migratedDatabase()
  const [first, second] = QUIZ_QUESTIONS
  const skipped = { ...second, skip: true as const }
  await seedQuizQuestions(database, [first, skipped])

  const bank = quizBank(database)
  assert.deepEqual((await bank.asked()).map(q => q.id), [first.id])
  assert.deepEqual(await bank.find(skipped.id), skipped)
})
