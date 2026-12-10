import './helpers/testEnv'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { quizPosts } from '#adapters/db/quizPosts'
import { migratedDatabase } from './helpers/database'

const RULES = { chatId: '-400', threadId: 7 }
const day = (n: number) => new Date(Date.UTC(2026, 11, n, 18))

test('recorded posts are the asked ids, newest first, and the newest one is the latest quiz', async () => {
  const store = quizPosts(await migratedDatabase())
  await store.recordPost(RULES, { messageId: 10, questionId: 'r1_01', postedAt: day(1) })
  await store.recordPost(RULES, { messageId: 20, questionId: 'r1_02', postedAt: day(8) })

  assert.deepEqual(await store.getAskedQuizIds(RULES), ['r1_02', 'r1_01'])
  assert.deepEqual(await store.getLatestQuiz(RULES), { messageId: 20, questionId: 'r1_02', postedAt: day(8), answered: false })
})

test('a recorded answer marks its poll answered at the given time, and only that one', async () => {
  const database = await migratedDatabase()
  const store = quizPosts(database)
  await store.recordPost(RULES, { messageId: 10, questionId: 'r1_01', postedAt: day(1) })
  await store.recordPost(RULES, { messageId: 20, questionId: 'r1_02', postedAt: day(8) })

  await store.recordAnswer(RULES, 20, day(9))

  assert.equal((await store.getLatestQuiz(RULES))?.answered, true)
  assert.deepEqual((await database.quizPost.findMany({ orderBy: { messageId: 'asc' } })).map(post => post.answeredAt), [null, day(9)])
  await store.recordPost(RULES, { messageId: 30, questionId: 'r1_03', postedAt: day(15) })
  assert.equal((await store.getLatestQuiz(RULES))?.answered, false)
})

test('another chat or topic has a history of its own', async () => {
  const store = quizPosts(await migratedDatabase())
  await store.recordPost(RULES, { messageId: 10, questionId: 'r1_01', postedAt: day(1) })

  assert.equal(await store.isEmpty(RULES), false)
  assert.equal(await store.isEmpty({ chatId: '-400' }), true)
  assert.deepEqual(await store.getAskedQuizIds({ chatId: '-500', threadId: 7 }), [])
  assert.equal(await store.getLatestQuiz({ chatId: '-400' }), undefined)
})

test('the import writes past posts into an empty chat, and nothing once it has posts', async () => {
  const store = quizPosts(await migratedDatabase())
  const past = [
    { messageId: 20, questionId: 'r1_02', postedAt: day(8) },
    { messageId: 10, questionId: 'r1_01', postedAt: day(1), answeredAt: day(2) }
  ]

  assert.equal(await store.importPosts(RULES, past), 2)
  assert.equal(await store.importPosts(RULES, [{ messageId: 5, questionId: 'r1_09', postedAt: day(1) }]), 0)
  assert.deepEqual(await store.getAskedQuizIds(RULES), ['r1_02', 'r1_01'])
})
